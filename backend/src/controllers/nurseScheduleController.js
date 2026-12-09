const { NurseSchedule, User, AuditLog } = require('../models');
const { Op } = require('sequelize');
const { validationResult } = require('express-validator');
const { getManilaTodayYmd, getManilaShift } = require('../utils/shiftHelper');
const { parseNurseRoles, formatNurseRoles } = require('../middlewares/chargeNurseGuard');
const { getIo } = require('../socket');

const SCHEDULE_INCLUDES = [
  { model: User, as: 'nurse', attributes: ['id', 'first_name', 'last_name', 'email', 'staff_position'] },
  { model: User, as: 'createdBy', attributes: ['id', 'first_name', 'last_name'] },
];

function extractDutyRoles(body = {}, fallback = 'Medication Nurse') {
  const fromArray = parseNurseRoles(body.duty_roles);
  if (fromArray.length > 0) return fromArray;
  const fromSingle = parseNurseRoles(body.duty_role);
  if (fromSingle.length > 0) return fromSingle;
  const fromFallback = parseNurseRoles(fallback);
  return fromFallback.length > 0 ? fromFallback : ['Medication Nurse'];
}

function serializeSchedule(sched) {
  if (!sched) return sched;
  const json = typeof sched.toJSON === 'function' ? sched.toJSON() : { ...sched };
  const roles = parseNurseRoles(json.duty_roles);
  json.duty_roles = roles.length > 0 ? roles : parseNurseRoles(json.duty_role);
  return json;
}

function emitNurseScheduleUpdate(payload) {
  try {
    const io = getIo();
    if (io) io.emit('nurse_schedule:updated', { ...payload, timestamp: new Date() });
  } catch (_) {}
}

/**
 * Sync User.staff_position with the nurse's active schedule for today (supports multi-role comma list).
 */
async function syncNurseStaffPosition(nurseId, todayYmd, preferredRoles = null) {
  if (preferredRoles && preferredRoles.length > 0) {
    const formatted = formatNurseRoles(preferredRoles);
    await User.update({ staff_position: formatted }, { where: { id: nurseId } });
    return formatted;
  }
  const activeEntry = await NurseSchedule.findOne({
    where: { schedule_date: todayYmd, nurse_id: nurseId, status: 'active' },
    order: [['activated_at', 'DESC'], ['updated_at', 'DESC']],
  });
  const activeRoles = activeEntry
    ? (parseNurseRoles(activeEntry.duty_roles).length > 0
        ? parseNurseRoles(activeEntry.duty_roles)
        : parseNurseRoles(activeEntry.duty_role))
    : [];
  const nextPosition = formatNurseRoles(activeRoles);
  await User.update({ staff_position: nextPosition }, { where: { id: nurseId } });
  return nextPosition;
}

exports.getAll = async (req, res, next) => {
  try {
    const where = {};
    if (req.query.date) where.schedule_date = req.query.date;
    if (req.query.nurse_id) where.nurse_id = req.query.nurse_id;
    if (req.query.shift) where.shift = req.query.shift;
    if (req.query.status) where.status = req.query.status;
    if (req.query.start_date || req.query.end_date) {
      where.schedule_date = {};
      if (req.query.start_date) where.schedule_date[Op.gte] = req.query.start_date;
      if (req.query.end_date) where.schedule_date[Op.lte] = req.query.end_date;
    }

    const schedules = await NurseSchedule.findAll({
      where,
      include: SCHEDULE_INCLUDES,
      order: [['schedule_date', 'ASC'], ['shift', 'ASC'], ['id', 'ASC']],
    });
    res.json({ success: true, data: schedules.map(serializeSchedule) });
  } catch (error) { next(error); }
};

exports.getToday = async (req, res, next) => {
  try {
    const todayYmd = req.query.date || getManilaTodayYmd();
    const currentShift = getManilaShift();

    const rawSchedules = await NurseSchedule.findAll({
      where: {
        schedule_date: todayYmd,
        status: { [Op.in]: ['scheduled', 'active'] },
      },
      include: SCHEDULE_INCLUDES,
      order: [['status', 'ASC'], ['shift', 'ASC'], ['updated_at', 'DESC']],
    });

    const schedules = rawSchedules.map(serializeSchedule);
    const activeSchedules = schedules.filter((s) => s.status === 'active');
    const myActive = req.user?.role === 'nurse'
      ? activeSchedules.find((s) => s.nurse_id === req.user.id) || null
      : null;

    res.json({
      success: true,
      data: {
        date: todayYmd,
        currentShift,
        activeCount: activeSchedules.length,
        activeSchedules,
        schedules,
        myActive,
      },
    });
  } catch (error) { next(error); }
};

/**
 * Nurse plans their OWN shift schedule (single day or date range) with 1 or more shift roles.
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
      shift = getManilaShift(),
      notes = null,
    } = req.body;

    const nurse_id = req.user.id;
    const nurse = await User.findOne({ where: { id: nurse_id, role: 'nurse', is_active: true } });
    if (!nurse) {
      return res.status(403).json({ success: false, message: 'Only active nurses can manage their own duty schedule.' });
    }

    const roles = extractDutyRoles(req.body);
    const primaryRole = roles[0];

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
      const existing = await NurseSchedule.findOne({
        where: { schedule_date: d, nurse_id, shift, status: { [Op.ne]: 'cancelled' } },
      });

      if (existing) {
        await existing.update({ duty_role: primaryRole, duty_roles: roles, notes: notes ?? existing.notes });
        if (existing.status === 'active' && d === todayYmd) {
          await syncNurseStaffPosition(nurse_id, todayYmd, roles);
        }
        saved.push(existing);
      } else {
        const created = await NurseSchedule.create({
          schedule_date: d,
          nurse_id,
          shift,
          duty_role: primaryRole,
          duty_roles: roles,
          status: 'scheduled',
          notes,
          created_by: req.user.id,
        });
        saved.push(created);
      }
    }

    await AuditLog.create({
      user_id: req.user.id,
      action: 'nurse_schedule_updated',
      entity_type: 'nurse_schedule',
      entity_id: saved[0].id,
      details: { dates, nurse_id, shift, duty_roles: roles },
      ip_address: req.ip,
    });

    emitNurseScheduleUpdate({ dates, nurse_id, shift, duty_roles: roles });

    const fullRecords = await NurseSchedule.findAll({
      where: { id: { [Op.in]: saved.map((s) => s.id) } },
      include: SCHEDULE_INCLUDES,
      order: [['schedule_date', 'ASC']],
    });

    res.status(201).json({ success: true, message: 'Nurse duty schedule saved.', data: fullRecords.map(serializeSchedule) });
  } catch (error) { next(error); }
};

/**
 * Nurse activates duty for TODAY and picks 1 or more roles for that shift:
 * Medication Nurse | Nurse Attendant | Charge Nurse.
 */
exports.activateToday = async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ success: false, message: errors.array()[0]?.msg || 'Validation failed.', errors: errors.array() });
  }

  try {
    const todayYmd = getManilaTodayYmd();
    const resolvedShift = req.body?.shift || getManilaShift();
    const roles = extractDutyRoles(req.body, req.user.staff_position || 'Medication Nurse');
    const primaryRole = roles[0];
    const notes = req.body?.notes ? String(req.body.notes).trim() : null;

    // Deactivate any other active shift for this nurse today
    await NurseSchedule.update(
      { status: 'scheduled', ended_at: new Date() },
      { where: { schedule_date: todayYmd, nurse_id: req.user.id, status: 'active', shift: { [Op.ne]: resolvedShift } } }
    );

    let schedule = await NurseSchedule.findOne({
      where: { schedule_date: todayYmd, nurse_id: req.user.id, shift: resolvedShift, status: { [Op.ne]: 'cancelled' } },
      order: [['id', 'ASC']],
    });

    const now = new Date();
    if (schedule) {
      await schedule.update({
        duty_role: primaryRole,
        duty_roles: roles,
        status: 'active',
        activated_at: now,
        ended_at: null,
        ...(notes !== null ? { notes } : {}),
      });
    } else {
      schedule = await NurseSchedule.create({
        schedule_date: todayYmd,
        nurse_id: req.user.id,
        shift: resolvedShift,
        duty_role: primaryRole,
        duty_roles: roles,
        status: 'active',
        notes,
        activated_at: now,
        created_by: req.user.id,
      });
    }

    await syncNurseStaffPosition(req.user.id, todayYmd, roles);

    await AuditLog.create({
      user_id: req.user.id,
      action: 'nurse_duty_activated',
      entity_type: 'nurse_schedule',
      entity_id: schedule.id,
      details: { schedule_date: todayYmd, shift: resolvedShift, duty_roles: roles },
      ip_address: req.ip,
    });

    emitNurseScheduleUpdate({ schedule_id: schedule.id, date: todayYmd, nurse_id: req.user.id, shift: resolvedShift, duty_roles: roles });

    const full = await NurseSchedule.findByPk(schedule.id, { include: SCHEDULE_INCLUDES });
    const updatedUser = await User.findByPk(req.user.id);

    res.status(201).json({
      success: true,
      message: `You are now on duty as ${roles.join(' + ')} (${resolvedShift} shift).`,
      data: { schedule: serializeSchedule(full), user: updatedUser },
    });
  } catch (error) { next(error); }
};

/**
 * Activate (today only) or end a scheduled nurse shift entry, supporting 1 or more roles.
 */
exports.updateStatus = async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ success: false, message: errors.array()[0]?.msg || 'Validation failed.', errors: errors.array() });
  }

  try {
    const schedule = await NurseSchedule.findByPk(req.params.id);
    if (!schedule) return res.status(404).json({ success: false, message: 'Schedule entry not found.' });
    if (schedule.nurse_id !== req.user.id) {
      return res.status(403).json({ success: false, message: 'You can only update your own duty schedule.' });
    }

    const todayYmd = getManilaTodayYmd();
    const { status } = req.body;
    const hasExplicitRoles = (Array.isArray(req.body.duty_roles) && req.body.duty_roles.length > 0) || Boolean(req.body.duty_role);
    const existingRoles = parseNurseRoles(schedule.duty_roles);
    const fallbackRoles = existingRoles.length > 0 ? existingRoles : parseNurseRoles(schedule.duty_role);
    const roles = hasExplicitRoles ? extractDutyRoles(req.body) : fallbackRoles;
    const primaryRole = roles[0];

    if (status === 'active' && schedule.schedule_date !== todayYmd) {
      return res.status(400).json({ success: false, message: "You can only activate today's duty schedule." });
    }

    const now = new Date();
    if (status === 'active') {
      await NurseSchedule.update(
        { status: 'scheduled', ended_at: now },
        { where: { schedule_date: todayYmd, nurse_id: req.user.id, status: 'active', id: { [Op.ne]: schedule.id } } }
      );
      await schedule.update({ status: 'active', duty_role: primaryRole, duty_roles: roles, activated_at: now, ended_at: null });
      await syncNurseStaffPosition(req.user.id, todayYmd, roles);
    } else {
      await schedule.update({ status: 'scheduled', ended_at: now });
      await syncNurseStaffPosition(req.user.id, todayYmd, null);
    }

    await AuditLog.create({
      user_id: req.user.id,
      action: status === 'active' ? 'nurse_duty_activated' : 'nurse_duty_ended',
      entity_type: 'nurse_schedule',
      entity_id: schedule.id,
      details: { schedule_date: schedule.schedule_date, shift: schedule.shift, duty_roles: roles },
      ip_address: req.ip,
    });

    emitNurseScheduleUpdate({ schedule_id: schedule.id, date: schedule.schedule_date, nurse_id: req.user.id });

    const full = await NurseSchedule.findByPk(schedule.id, { include: SCHEDULE_INCLUDES });
    const updatedUser = await User.findByPk(req.user.id);

    res.json({
      success: true,
      message: status === 'active' ? `You are now on duty as ${roles.join(' + ')}.` : 'Shift duty ended.',
      data: { schedule: serializeSchedule(full), user: updatedUser },
    });
  } catch (error) { next(error); }
};

exports.remove = async (req, res, next) => {
  try {
    const schedule = await NurseSchedule.findByPk(req.params.id);
    if (!schedule) return res.status(404).json({ success: false, message: 'Schedule entry not found.' });
    if (schedule.nurse_id !== req.user.id) {
      return res.status(403).json({ success: false, message: 'You can only remove your own duty schedule.' });
    }
    const wasActive = schedule.status === 'active';
    const schedDate = schedule.schedule_date;
    await schedule.destroy();
    if (wasActive && schedDate === getManilaTodayYmd()) {
      await syncNurseStaffPosition(req.user.id, schedDate, null);
    }
    emitNurseScheduleUpdate({ schedule_id: req.params.id, nurse_id: req.user.id });
    res.json({ success: true, message: 'Schedule entry removed.' });
  } catch (error) { next(error); }
};
