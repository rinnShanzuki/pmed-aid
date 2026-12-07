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

exports.getToday = async (req, res, next) => {
  try {
    const todayYmd = req.query.date || getManilaTodayYmd();
    const schedules = await DoctorSchedule.findAll({
      where: {
        schedule_date: todayYmd,
        status: { [Op.in]: ['scheduled', 'active'] },
      },
      include: SCHEDULE_INCLUDES,
      order: [['is_reliever', 'DESC'], ['updated_at', 'DESC']],
    });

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

/**
 * Create or update daily duty doctor schedule(s).
 * Supports single `schedule_date` or multi-day range (`start_date` + `end_date`) for 1-week duty rotations.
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
      doctor_id,
      shift_type = '24_hour',
      is_reliever = false,
      relieved_doctor_id = null,
      notes = null,
    } = req.body;

    const doctor = await User.findOne({ where: { id: doctor_id, role: 'doctor', is_active: true } });
    if (!doctor) {
      return res.status(404).json({ success: false, message: 'Active doctor account not found.' });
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

    const saved = [];
    for (const d of dates) {
      const existing = await DoctorSchedule.findOne({
        where: { schedule_date: d, shift_type, status: { [Op.ne]: 'cancelled' } },
      });

      if (existing) {
        await existing.update({
          doctor_id,
          is_reliever: Boolean(is_reliever),
          relieved_doctor_id: is_reliever ? (relieved_doctor_id || existing.doctor_id) : null,
          status: 'scheduled',
          notes,
        });
        saved.push(existing);
      } else {
        const created = await DoctorSchedule.create({
          schedule_date: d,
          doctor_id,
          shift_type,
          is_reliever: Boolean(is_reliever),
          relieved_doctor_id: is_reliever ? relieved_doctor_id : null,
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

    try {
      const io = getIo();
      if (io) io.emit('doctor_schedule:updated', { dates, doctor_id, timestamp: new Date() });
    } catch (_) {}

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

    const { reliever_doctor_id, notes } = req.body;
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

exports.remove = async (req, res, next) => {
  try {
    const schedule = await DoctorSchedule.findByPk(req.params.id);
    if (!schedule) return res.status(404).json({ success: false, message: 'Schedule entry not found.' });
    await schedule.destroy();
    res.json({ success: true, message: 'Schedule entry removed.' });
  } catch (error) { next(error); }
};
