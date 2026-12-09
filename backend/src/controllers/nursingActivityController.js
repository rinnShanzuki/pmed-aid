const {
  NursingActivity, Admission, Patient, Room, Bed, User,
  MedicationSchedule, MedicationLog, PrescriptionItem, RoomTransfer, ExternalTransfer, AuditLog
} = require('../models');
const { Op } = require('sequelize');
const { validationResult } = require('express-validator');
const { getManilaShift } = require('../utils/shiftHelper');
const { getManilaDayBounds, getManilaDayBoundsFromYmd } = require('../utils/timezone');
const { isChargeNurseUser, parseNurseRoles } = require('../middlewares/chargeNurseGuard');
const { getIo } = require('../socket');

const ACTIVITY_REQUIRED_ROLE = {
  oral_medication: 'Medication Nurse',
  antibiotic_injection: 'Medication Nurse',
  basket_refill_check: 'Medication Nurse',
  iv_fluid_start: 'Nurse Attendant',
  iv_fluid_replace: 'Nurse Attendant',
  vital_signs: 'Nurse Attendant',
  lab_specimen: 'Nurse Attendant',
  order_carryout: 'Charge Nurse',
  shift_endorsement: 'Charge Nurse',
};

const ROLE_CONTEXT_TO_LABEL = {
  medication_nurse: 'Medication Nurse',
  nursing_attendant: 'Nurse Attendant',
  charge_nurse: 'Charge Nurse',
};

function resolveDefaultRoleContext(user) {
  if (!user) return 'medication_nurse';
  if (user.role === 'doctor') return 'doctor';
  if (user.role === 'nurse') {
    const roles = parseNurseRoles(user.staff_position);
    if (roles.includes('Charge Nurse')) return 'charge_nurse';
    if (roles.includes('Medication Nurse')) return 'medication_nurse';
    if (roles.includes('Nurse Attendant')) return 'nursing_attendant';
    return 'medication_nurse';
  }
  return 'charge_nurse';
}

exports.create = async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ success: false, message: errors.array()[0]?.msg || 'Validation failed.', errors: errors.array() });
  }

  try {
    const {
      admission_id,
      patient_id,
      staff_role_context,
      shift,
      activity_type,
      title,
      details,
      notes,
      performed_at,
    } = req.body;

    // Gate nursing activities & role contexts by the nurse's active shift duty role(s)
    if (req.user.role === 'nurse') {
      const activeRoles = parseNurseRoles(req.user.staff_position);
      if (activeRoles.length === 0) {
        return res.status(403).json({
          success: false,
          message: 'Please activate your shift duty and select your role(s) before logging nursing activities.',
        });
      }
      const requiredRole = ACTIVITY_REQUIRED_ROLE[activity_type];
      if (requiredRole && !activeRoles.includes(requiredRole)) {
        return res.status(403).json({
          success: false,
          message: `Access denied. Only an on-duty ${requiredRole} can log this activity.`,
        });
      }
      const contextLabel = ROLE_CONTEXT_TO_LABEL[staff_role_context];
      if (contextLabel && !activeRoles.includes(contextLabel)) {
        return res.status(403).json({
          success: false,
          message: `Access denied. You do not hold the ${contextLabel} duty role for this shift.`,
        });
      }
    }

    const admission = await Admission.findByPk(admission_id);
    if (!admission) return res.status(404).json({ success: false, message: 'Admission not found.' });

    const resolvedTime = performed_at ? new Date(performed_at) : new Date();
    const resolvedShift = shift || getManilaShift(resolvedTime);
    const resolvedRoleContext = staff_role_context || resolveDefaultRoleContext(req.user);

    const activity = await NursingActivity.create({
      admission_id: admission.id,
      patient_id: patient_id || admission.patient_id,
      performed_by: req.user.id,
      staff_role_context: resolvedRoleContext,
      shift: resolvedShift,
      activity_type,
      title: title || null,
      details: details || null,
      notes: notes || null,
      performed_at: resolvedTime,
    });

    await AuditLog.create({
      user_id: req.user.id,
      action: 'nursing_activity_logged',
      entity_type: 'admission',
      entity_id: admission.id,
      details: { activity_id: activity.id, activity_type, shift: resolvedShift, staff_role_context: resolvedRoleContext },
      ip_address: req.ip,
    });

    try {
      const io = getIo();
      if (io) io.emit('nursing_activity:created', { admission_id: admission.id, activity_id: activity.id, timestamp: resolvedTime });
    } catch (_) {}

    const full = await NursingActivity.findByPk(activity.id, {
      include: [
        { model: User, as: 'performedBy', attributes: ['id', 'first_name', 'last_name', 'role', 'staff_position'] },
        { model: Patient, as: 'patient', attributes: ['id', 'first_name', 'last_name'] },
      ],
    });

    res.status(201).json({ success: true, message: 'Nursing activity recorded.', data: full });
  } catch (error) { next(error); }
};

exports.getAll = async (req, res, next) => {
  try {
    const where = {};
    if (req.query.admission_id) where.admission_id = req.query.admission_id;
    if (req.query.patient_id) where.patient_id = req.query.patient_id;
    if (req.query.performed_by) where.performed_by = req.query.performed_by;
    if (req.query.activity_type) where.activity_type = req.query.activity_type;
    if (req.query.shift) where.shift = req.query.shift;
    if (req.query.date) {
      const { start, end } = getManilaDayBoundsFromYmd(req.query.date);
      where.performed_at = { [Op.gte]: start, [Op.lt]: end };
    }

    const activities = await NursingActivity.findAll({
      where,
      include: [
        { model: User, as: 'performedBy', attributes: ['id', 'first_name', 'last_name', 'role', 'staff_position'] },
        { model: Patient, as: 'patient', attributes: ['id', 'first_name', 'last_name'] },
      ],
      order: [['performed_at', 'DESC']],
    });
    res.json({ success: true, data: activities });
  } catch (error) { next(error); }
};

/**
 * Shift Endorsement & Ward Census Summary:
 * Returns exact active inpatient census count + per-patient summary (room/bed, doctor,
 * active meds, recent per-nurse activities, active IV fluids, DAR notes, transfers)
 * so outgoing & incoming shifts tally 1:1.
 */
exports.getShiftEndorsement = async (req, res, next) => {
  try {
    const now = new Date();
    const { start: todayStart, end: todayEnd } = getManilaDayBounds(now, 0);
    const activeShift = req.query.shift || getManilaShift(now);

    const activeAdmissions = await Admission.findAll({
      where: { status: { [Op.in]: ['admitted', 'pending_transfer'] } },
      include: [
        { model: Patient, as: 'patient', attributes: ['id', 'first_name', 'last_name', 'age', 'gender'] },
        { model: Room, as: 'room', attributes: ['id', 'room_number', 'room_type'] },
        { model: Bed, as: 'bed', attributes: ['id', 'bed_number'] },
        { model: User, as: 'doctor', attributes: ['id', 'first_name', 'last_name'] },
        { model: User, as: 'assignedNurse', attributes: ['id', 'first_name', 'last_name', 'staff_position'] },
      ],
      order: [['admission_date', 'ASC']],
    });

    const admissionIds = activeAdmissions.map((a) => a.id);

    const [recentActivities, todaySchedules, recentRoomTransfers, pendingExternalTransfers] = admissionIds.length
      ? await Promise.all([
          NursingActivity.findAll({
            where: { admission_id: { [Op.in]: admissionIds } },
            include: [{ model: User, as: 'performedBy', attributes: ['id', 'first_name', 'last_name', 'staff_position'] }],
            order: [['performed_at', 'DESC']],
          }),
          MedicationSchedule.findAll({
            where: {
              admission_id: { [Op.in]: admissionIds },
              scheduled_time: { [Op.gte]: todayStart, [Op.lt]: todayEnd },
            },
            include: [
              { model: PrescriptionItem, as: 'prescriptionItem', attributes: ['medication_name', 'dosage', 'route'] },
              { model: User, as: 'administeredBy', attributes: ['id', 'first_name', 'last_name'] },
            ],
            order: [['scheduled_time', 'ASC']],
          }),
          RoomTransfer.findAll({
            where: { admission_id: { [Op.in]: admissionIds } },
            include: [
              { model: Room, as: 'fromRoom', attributes: ['room_number'] },
              { model: Room, as: 'toRoom', attributes: ['room_number'] },
              { model: User, as: 'transferredBy', attributes: ['first_name', 'last_name'] },
            ],
            order: [['transferred_at', 'DESC']],
          }),
          ExternalTransfer.findAll({
            where: { admission_id: { [Op.in]: admissionIds }, status: 'pending_confirmation' },
            order: [['requested_at', 'DESC']],
          }),
        ])
      : [[], [], [], []];

    const patients = activeAdmissions.map((adm) => {
      const acts = recentActivities.filter((x) => x.admission_id === adm.id);
      const scheds = todaySchedules.filter((x) => x.admission_id === adm.id);
      const transfers = recentRoomTransfers.filter((x) => x.admission_id === adm.id);
      const extTransfer = pendingExternalTransfers.find((x) => x.admission_id === adm.id) || null;

      const latestIv = acts.find((x) => ['iv_fluid_start', 'iv_fluid_replace'].includes(x.activity_type)) || null;
      const latestVitals = acts.find((x) => x.activity_type === 'vital_signs') || null;
      const latestDar = acts.find((x) => x.activity_type === 'dar_note') || null;
      const darNotes = acts.filter((x) => x.activity_type === 'dar_note').slice(0, 10);
      const latestOrderCarryout = acts.find((x) => x.activity_type === 'order_carryout') || null;
      const shiftEndorsed = acts.find((x) => x.activity_type === 'shift_endorsement' && x.shift === activeShift && x.performed_at >= todayStart && x.performed_at < todayEnd) || null;

      return {
        admissionId: adm.id,
        status: adm.status,
        watcherCount: adm.watcher_count,
        oxygenRequired: adm.oxygen_required,
        patient: adm.patient,
        room: adm.room,
        bed: adm.bed,
        doctor: adm.doctor,
        assignedNurse: adm.assignedNurse,
        diagnosis: adm.diagnosis,
        latestIv,
        latestVitals,
        latestDar,
        darNotes,
        latestOrderCarryout,
        shiftEndorsed,
        recentActivities: acts.slice(0, 10),
        medicationsSummary: {
          completed: scheds.filter((s) => ['completed', 'administered'].includes(s.status)).length,
          pending: scheds.filter((s) => s.status === 'pending').length,
          missedOrRefused: scheds.filter((s) => ['missed', 'refused'].includes(s.status)).length,
          schedules: scheds,
        },
        recentRoomTransfers: transfers.slice(0, 3),
        pendingExternalTransfer: extTransfer,
      };
    });

    res.json({
      success: true,
      data: {
        shift: activeShift,
        timestamp: now,
        censusCount: activeAdmissions.length,
        pendingExternalTransferCount: pendingExternalTransfers.length,
        patients,
      },
    });
  } catch (error) { next(error); }
};

/**
 * Charge Nurse Batch Shift Endorsement Sign-Off:
 * Records shift_endorsement across all active inpatients for the current/selected shift.
 */
exports.signOffShiftEndorsement = async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ success: false, message: errors.array()[0]?.msg || 'Validation failed.', errors: errors.array() });
  }

  try {
    if (req.user.role === 'nurse' && !isChargeNurseUser(req.user)) {
      return res.status(403).json({
        success: false,
        message: 'Only a Charge Nurse can sign off the ward shift endorsement.',
      });
    }

    const now = new Date();
    const resolvedShift = req.body.shift || getManilaShift(now);
    const notes = req.body.notes ? String(req.body.notes).trim() : null;
    const roleContext = req.user.role === 'doctor' ? 'doctor' : 'charge_nurse';

    const activeAdmissions = await Admission.findAll({
      where: { status: { [Op.in]: ['admitted', 'pending_transfer'] } },
      attributes: ['id', 'patient_id'],
    });

    if (activeAdmissions.length === 0) {
      return res.json({ success: true, message: 'Ward census is 0; shift endorsement logged.', data: { count: 0, shift: resolvedShift } });
    }

    const rows = activeAdmissions.map((adm) => ({
      admission_id: adm.id,
      patient_id: adm.patient_id,
      performed_by: req.user.id,
      staff_role_context: roleContext,
      shift: resolvedShift,
      activity_type: 'shift_endorsement',
      title: `Charge Nurse Shift Sign-Off (${resolvedShift})`,
      details: { census_count: activeAdmissions.length },
      notes: notes || `Ward census (${activeAdmissions.length} patients) signed off by ${req.user.first_name} ${req.user.last_name}`,
      performed_at: now,
    }));

    await NursingActivity.bulkCreate(rows);

    await AuditLog.create({
      user_id: req.user.id,
      action: 'shift_endorsement_signed_off',
      entity_type: 'admission',
      entity_id: activeAdmissions[0].id,
      details: { shift: resolvedShift, census_count: activeAdmissions.length, notes },
      ip_address: req.ip,
    });

    try {
      const io = getIo();
      if (io) io.emit('nursing_activity:created', { shift: resolvedShift, census_count: activeAdmissions.length, timestamp: now });
    } catch (_) {}

    res.status(201).json({
      success: true,
      message: `Shift endorsement signed off for ${activeAdmissions.length} inpatient(s).`,
      data: { count: activeAdmissions.length, shift: resolvedShift },
    });
  } catch (error) { next(error); }
};
