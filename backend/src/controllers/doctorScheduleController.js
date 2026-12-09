const { DoctorSchedule, User, AuditLog } = require('../models');
const { Op } = require('sequelize');
const { validationResult } = require('express-validator');
const { getManilaTodayYmd } = require('../utils/shiftHelper');
const { getIo } = require('../socket');

const SCHEDULE_INCLUDES = [
  { model: User, as: 'doctor', attributes: ['id', 'first_name', 'last_name', 'department', 'email'] },
  { model: User, as: 'relievedDoctor', attributes: ['id', 'first_name', 'last_name', 'department'] },
  { model: User, as: 'createdBy', attributes: ['id', 'first_name', 'last_name'] },
];

exports.getAll = async (req, res, next) => {
  try {
    const where = {};
    if (req.query.date) where.schedule_date = req.query.date;
    if (req.query.doctor_id) where.doctor_id = req.query.doctor_id;
    if (req.query.status) where.status = req.query.status;
    if (req.query.start_date || req.query.end_date) {
      where.schedule_date = {};
      if (req.query.start_date) where.schedule_date[Op.gte] = req.query.start_date;
      if (req.query.end_date) where.schedule_date[Op.lte] = req.query.end_date;
    }

    const schedules = await DoctorSchedule.findAll({
      where,
      include: SCHEDULE_INCLUDES,
      order: [['schedule_date', 'ASC'], ['shift_type', 'ASC']],
    });
    res.json({ success: true, data: schedules });
  } catch (error) { next(error); }
};

async function resolveTodayScheduleRecord(dateYmd = getManilaTodayYmd()) {
  const schedules = await DoctorSchedule.findAll({
    where: {
      schedule_date: dateYmd,
      status: { [Op.in]: ['scheduled', 'active'] },
    },
    include: SCHEDULE_INCLUDES,
    order: [['is_reliever', 'DESC'], ['updated_at', 'DESC']],
  });

  // Prioritize doctors who have activated duty ('active') over those only 'scheduled'
  schedules.sort((a, b) => (b.status === 'active' ? 1 : 0) - (a.status === 'active' ? 1 : 0));
  return schedules;
}

exports.resolveTodayDoctor = async (dateYmd = getManilaTodayYmd()) => {
  const schedules = await resolveTodayScheduleRecord(dateYmd);
  return schedules[0]?.doctor || null;
};

exports.getToday = async (req, res, next) => {
  try {
    const todayYmd = req.query.date || getManilaTodayYmd();
    const schedules = await resolveTodayScheduleRecord(todayYmd);

    res.json({
      success: true,
      data: {
        date: todayYmd,
        hasScheduledDoctor: schedules.length > 0,
        primaryDoctor: schedules[0]?.doctor || null,
        schedules,
      },
    });
  } catch (error) { next(error); }
};

function emitScheduleUpdate(payload) {
  try {
    const io = getIo();
    if (io) io.emit('doctor_schedule:updated', { ...payload, timestamp: new Date() });
  } catch (_) {}
}

/**
 * Active doctors list (used by the doctor portal to pick a reliever; /users is admin/info-desk only).
 */
exports.getDoctors = async (req, res, next) => {
  try {
    const doctors = await User.findAll({
      where: { role: 'doctor', is_active: true },
      attributes: ['id', 'first_name', 'last_name', 'department'],
      order: [['first_name', 'ASC'], ['last_name', 'ASC']],
    });
    res.json({ success: true, data: doctors });
  } catch (error) { next(error); }
};

/**
 * Doctors plan their OWN duty schedule (single day or date range).
 * The roster is informational for Admin / Info Desk; only doctors can create entries,
 * and always for themselves. Entries start as 'scheduled' until the doctor activates them.
 */
exports.upsert = async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ success: false, message: errors.array()[0]?.msg || 'Validation failed.', errors: errors.array() });
  }

  try {
    const {
      schedule_date,
      start_date,
      end_date,
      shift_type = '24_hour',
      notes = null,
    } = req.body;
    const doctor_id = req.user.id;
    const is_reliever = false;
    const relieved_doctor_id = null;

    const doctor = await User.findOne({ where: { id: doctor_id, role: 'doctor', is_active: true } });
    if (!doctor) {
      return res.status(403).json({ success: false, message: 'Only active doctors can set their own duty schedule.' });
    }

    const dates = [];
    if (start_date && end_date) {
      let cur = new Date(`${start_date}T00:00:00Z`);
      const last = new Date(`${end_date}T00:00:00Z`);
      while (cur <= last && dates.length < 31) {
        dates.push(cur.toISOString().slice(0, 10));
        cur.setUTCDate(cur.getUTCDate() + 1);
      }
    } else if (schedule_date) {
      dates.push(schedule_date);
    }

    if (dates.length === 0) {
      return res.status(400).json({ success: false, message: 'Valid schedule_date or start_date/end_date is required.' });
    }

    const todayYmd = getManilaTodayYmd();
    if (dates.some((d) => d < todayYmd)) {
      return res.status(400).json({ success: false, message: 'Duty schedule cannot be set for past dates.' });
    }

    const saved = [];
    for (const d of dates) {
      // Several doctors may be available on the same day; an entry is unique per doctor + date + shift.
      const existing = await DoctorSchedule.findOne({
        where: { schedule_date: d, doctor_id, shift_type, status: { [Op.ne]: 'cancelled' } },
      });

      if (existing) {
        await existing.update({ notes: notes ?? existing.notes });
        saved.push(existing);
      } else {
        const created = await DoctorSchedule.create({
          schedule_date: d,
          doctor_id,
          shift_type,
          is_reliever: Boolean(is_reliever),
          relieved_doctor_id,
          status: 'scheduled',
          notes,
          created_by: req.user.id,
        });
        saved.push(created);
      }
    }

    await AuditLog.create({
      user_id: req.user.id,
      action: 'doctor_schedule_updated',
      entity_type: 'doctor_schedule',
      entity_id: saved[0].id,
      details: { dates, doctor_id, shift_type, is_reliever },
      ip_address: req.ip,
    });

    emitScheduleUpdate({ dates, doctor_id });

    const fullRecords = await DoctorSchedule.findAll({
      where: { id: { [Op.in]: saved.map((s) => s.id) } },
      include: SCHEDULE_INCLUDES,
      order: [['schedule_date', 'ASC']],
    });

    res.status(201).json({ success: true, message: 'Doctor duty schedule saved.', data: fullRecords });
  } catch (error) { next(error); }
};

/**
 * Swap / assign a reliever doctor for an existing scheduled day (replaces informal GC swap).
 */
exports.assignReliever = async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ success: false, message: errors.array()[0]?.msg || 'Validation failed.', errors: errors.array() });
  }

  try {
    const schedule = await DoctorSchedule.findByPk(req.params.id);
    if (!schedule) return res.status(404).json({ success: false, message: 'Schedule entry not found.' });
    if (schedule.doctor_id !== req.user.id) {
      return res.status(403).json({ success: false, message: 'You can only hand over your own duty schedule.' });
    }

    const { reliever_doctor_id, notes } = req.body;
    if (String(reliever_doctor_id) === String(req.user.id)) {
      return res.status(400).json({ success: false, message: 'Please choose a different doctor as reliever.' });
    }
    const reliever = await User.findOne({ where: { id: reliever_doctor_id, role: 'doctor', is_active: true } });
    if (!reliever) return res.status(404).json({ success: false, message: 'Active reliever doctor not found.' });

    const originalDocId = schedule.relieved_doctor_id || schedule.doctor_id;
    await schedule.update({
      relieved_doctor_id: originalDocId,
      doctor_id: reliever.id,
      is_reliever: true,
      status: 'active',
      notes: notes || schedule.notes || 'Reliever assigned',
    });

    await AuditLog.create({
      user_id: req.user.id,
      action: 'doctor_reliever_assigned',
      entity_type: 'doctor_schedule',
      entity_id: schedule.id,
      details: { schedule_date: schedule.schedule_date, relieved_doctor_id: originalDocId, reliever_doctor_id: reliever.id },
      ip_address: req.ip,
    });

    try {
      const io = getIo();
      if (io) io.emit('doctor_schedule:updated', { schedule_id: schedule.id, date: schedule.schedule_date, timestamp: new Date() });
    } catch (_) {}

    const full = await DoctorSchedule.findByPk(schedule.id, { include: SCHEDULE_INCLUDES });
    res.json({ success: true, message: 'Reliever doctor assigned.', data: full });
  } catch (error) { next(error); }
};

/**
 * A doctor activates (goes on duty) or deactivates their own schedule for TODAY.
 * Activating makes the doctor show as "On Duty" in the duty roster for Admin / Info Desk.
 */
exports.updateStatus = async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ success: false, message: errors.array()[0]?.msg || 'Validation failed.', errors: errors.array() });
  }

  try {
    const schedule = await DoctorSchedule.findByPk(req.params.id);
    if (!schedule) return res.status(404).json({ success: false, message: 'Schedule entry not found.' });
    if (schedule.doctor_id !== req.user.id) {
      return res.status(403).json({ success: false, message: 'You can only change your own duty schedule.' });
    }

    const { status } = req.body;
    if (status === 'active' && schedule.schedule_date !== getManilaTodayYmd()) {
      return res.status(400).json({ success: false, message: "You can only activate today's duty schedule." });
    }

    await schedule.update({ status });

    await AuditLog.create({
      user_id: req.user.id,
      action: status === 'active' ? 'doctor_duty_activated' : 'doctor_duty_deactivated',
      entity_type: 'doctor_schedule',
      entity_id: schedule.id,
      details: { schedule_date: schedule.schedule_date, shift_type: schedule.shift_type },
      ip_address: req.ip,
    });

    emitScheduleUpdate({ schedule_id: schedule.id, date: schedule.schedule_date, doctor_id: req.user.id });

    const full = await DoctorSchedule.findByPk(schedule.id, { include: SCHEDULE_INCLUDES });
    res.json({
      success: true,
      message: status === 'active' ? 'You are now on duty.' : 'Duty set back to scheduled.',
      data: full,
    });
  } catch (error) { next(error); }
};

/**
 * One-click "Go On Duty Today": activates today's schedule for the logged-in doctor,
 * creating a 24-hour entry for today if none exists.
 */
exports.activateToday = async (req, res, next) => {
  try {
    const todayYmd = getManilaTodayYmd();
    let schedule = await DoctorSchedule.findOne({
      where: { schedule_date: todayYmd, doctor_id: req.user.id, status: { [Op.in]: ['scheduled', 'active'] } },
      order: [['id', 'ASC']],
    });

    if (schedule) {
      await schedule.update({ status: 'active' });
    } else {
      schedule = await DoctorSchedule.create({
        schedule_date: todayYmd,
        doctor_id: req.user.id,
        shift_type: req.body?.shift_type || '24_hour',
        status: 'active',
        notes: req.body?.notes || null,
        created_by: req.user.id,
      });
    }

    await AuditLog.create({
      user_id: req.user.id,
      action: 'doctor_duty_activated',
      entity_type: 'doctor_schedule',
      entity_id: schedule.id,
      details: { schedule_date: todayYmd, shift_type: schedule.shift_type },
      ip_address: req.ip,
    });

    emitScheduleUpdate({ schedule_id: schedule.id, date: todayYmd, doctor_id: req.user.id });

    const full = await DoctorSchedule.findByPk(schedule.id, { include: SCHEDULE_INCLUDES });
    res.status(201).json({ success: true, message: 'You are now on duty for today.', data: full });
  } catch (error) { next(error); }
};

exports.remove = async (req, res, next) => {
  try {
    const schedule = await DoctorSchedule.findByPk(req.params.id);
    if (!schedule) return res.status(404).json({ success: false, message: 'Schedule entry not found.' });
    if (schedule.doctor_id !== req.user.id) {
      return res.status(403).json({ success: false, message: 'You can only remove your own duty schedule.' });
    }
    await schedule.destroy();
    emitScheduleUpdate({ schedule_id: req.params.id, doctor_id: req.user.id });
    res.json({ success: true, message: 'Schedule entry removed.' });
  } catch (error) { next(error); }
};
