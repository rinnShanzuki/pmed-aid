const { MedicationSchedule, MedicationLog, PrescriptionItem, Patient, User, AuditLog, Admission, NursingActivity } = require('../models');
const { Op } = require('sequelize');
const { notifyInfoDesk, createNotification } = require('../utils/notificationHelper');
const { getManilaDayBoundsFromYmd } = require('../utils/timezone');
const { getManilaShift, classifyMedicationActivity } = require('../utils/shiftHelper');
const { getIo } = require('../socket');
const { invalidateRiskCache } = require('../ml/riskScorer');
const { parseNurseRoles } = require('../middlewares/chargeNurseGuard');
const { checkAndQueuePrescriptionCompletionFollowup } = require('../utils/followupHelper');

function emitScheduleSync(schedule) {
  invalidateRiskCache();
  try {
    const io = getIo();
    if (io) {
      io.emit('schedule:updated', {
        id: schedule.id,
        status: schedule.status,
        patient_id: schedule.patient_id,
        admission_id: schedule.admission_id,
        prescription_id: schedule.prescription_id,
        administered_at: schedule.administered_at,
        timestamp: new Date(),
      });
    }
  } catch (_) {}
}

const SCHEDULE_INCLUDES = [
  { model: PrescriptionItem, as: 'prescriptionItem', attributes: ['medication_name', 'dosage', 'route'] },
  { model: Patient, as: 'patient', attributes: ['id', 'first_name', 'last_name'] },
  { model: User, as: 'administeredBy', attributes: ['id', 'first_name', 'last_name'] },
];

exports.getAll = async (req, res, next) => {
  try {
    const where = {};
    if (req.query.patient_id) where.patient_id = req.query.patient_id;
    if (req.query.admission_id) where.admission_id = req.query.admission_id;
    if (req.query.status) where.status = req.query.status;
    if (req.query.date) {
      const { start, end } = getManilaDayBoundsFromYmd(req.query.date);
      where.scheduled_time = { [Op.gte]: start, [Op.lt]: end };
    }

    let scheduleIncludes = [...SCHEDULE_INCLUDES];

    let nurseAdmissions = [];
    if (req.user.role === 'nurse') {
      const { Admission, Room, Bed } = require('../models');
      const nurseWhere = req.query.all_ward === 'true'
        ? { status: { [Op.in]: ['admitted', 'pending_transfer'] } }
        : { assigned_nurse_id: { [Op.or]: [req.user.id, null] }, status: { [Op.in]: ['admitted', 'pending_transfer'] } };

      nurseAdmissions = await Admission.findAll({
        where: nurseWhere,
        attributes: ['id', 'patient_id', 'assigned_nurse_id', 'room_id', 'bed_id'],
        include: [
          { model: Room, as: 'room', attributes: ['id', 'room_number', 'room_type'] },
          { model: Bed, as: 'bed', attributes: ['id', 'bed_number'] },
        ]
      });

      if (!nurseAdmissions.length) {
        return res.json({ success: true, data: [] });
      }

      const admissionIds = nurseAdmissions.map(a => a.id);
      const patientIds = nurseAdmissions.map(a => a.patient_id);

      where[Op.or] = [
        { admission_id: { [Op.in]: admissionIds } },
        { patient_id: { [Op.in]: patientIds } }
      ];

      scheduleIncludes.push({
        model: Admission,
        as: 'admission',
        required: false,
        attributes: ['id', 'assigned_nurse_id', 'room_id', 'bed_id'],
        include: [
          { model: Room, as: 'room', attributes: ['id', 'room_number', 'room_type'] },
          { model: Bed, as: 'bed', attributes: ['id', 'bed_number'] },
        ]
      });
    }

    const schedules = await MedicationSchedule.findAll({
      where,
      include: scheduleIncludes,
      order: [['scheduled_time', 'ASC']],
    });

    if (req.user.role === 'nurse' && nurseAdmissions.length > 0) {
      const admissionByPatient = new Map(nurseAdmissions.map(a => [a.patient_id, a]));
      schedules.forEach(s => {
        if (!s.admission && admissionByPatient.has(s.patient_id)) {
          s.setDataValue('admission', admissionByPatient.get(s.patient_id));
        }
      });
    }

    res.json({ success: true, data: schedules });
  } catch (error) { next(error); }
};

exports.getByPatient = async (req, res, next) => {
  try {
    const where = { patient_id: req.params.patientId };
    if (req.query.status) where.status = req.query.status;

    const schedules = await MedicationSchedule.findAll({
      where, include: SCHEDULE_INCLUDES, order: [['scheduled_time', 'ASC']],
    });
    res.json({ success: true, data: schedules });
  } catch (error) { next(error); }
};

exports.getById = async (req, res, next) => {
  try {
    const schedule = await MedicationSchedule.findByPk(req.params.id, { include: SCHEDULE_INCLUDES });
    if (!schedule) return res.status(404).json({ success: false, message: 'Schedule not found.' });
    res.json({ success: true, data: schedule });
  } catch (error) { next(error); }
};

exports.administer = async (req, res, next) => {
  try {
    const schedule = await MedicationSchedule.findByPk(req.params.id);
    if (!schedule) return res.status(404).json({ success: false, message: 'Schedule not found.' });
    if (schedule.status === 'administered') return res.status(400).json({ success: false, message: 'Already administered.' });

    const newStatus = req.body.status || 'administered'; // could be 'refused' or 'pending'

    if (newStatus !== 'pending' && req.user?.role === 'nurse' && !parseNurseRoles(req.user.staff_position).includes('Medication Nurse')) {
      return res.status(403).json({
        success: false,
        message: 'Only an on-duty Medication Nurse can scan or administer scheduled doses.',
      });
    }

    const administered_by = req.body.administered_by || req.user.id;

    if (newStatus === 'pending') {
      await schedule.update({
        status: 'pending',
        scheduled_time: req.body.scheduled_time || schedule.scheduled_time,
        administered_by: administered_by, // Temporary storage for assigned nurse
        notes: req.body.notes,
      });

      const fullSchedule = await MedicationSchedule.findByPk(schedule.id, {
        include: [
          { model: PrescriptionItem, as: 'prescriptionItem', attributes: ['medication_name'] },
          { model: Patient, as: 'patient', attributes: ['first_name', 'last_name'] },
        ],
      });

      await createNotification({
        user_id: administered_by,
        type: 'alert',
        title: 'Dose Rescheduled & Assigned',
        message: `You have been assigned to administer ${fullSchedule?.prescriptionItem?.medication_name || 'a medication'} for ${fullSchedule?.patient?.first_name} ${fullSchedule?.patient?.last_name}.`,
        priority: 'high',
        related_schedule_id: schedule.id,
      });

      emitScheduleSync(schedule);
      return res.json({ success: true, message: 'Dose rescheduled.', data: schedule });
    }

    const administered_at = req.body.administered_at ? new Date(req.body.administered_at) : new Date();

    const itemRecord = await PrescriptionItem.findByPk(schedule.prescription_item_id, {
      attributes: ['medication_name', 'dosage', 'route'],
    });
    const activityType = req.body.activity_type || classifyMedicationActivity(itemRecord);
    const shift = req.body.shift || getManilaShift(administered_at);

    await schedule.update({
      status: newStatus,
      administered_by,
      administered_at,
      notes: req.body.notes,
      qr_scan_reference: req.body.qr_scan_reference || null,
    });

    await MedicationLog.create({
      schedule_id: schedule.id,
      patient_id: schedule.patient_id,
      action: 'administered',
      activity_type: activityType,
      shift,
      performed_by: req.user.id,
      notes: req.body.notes,
    });

    // Mirror administered prescribed doses into NursingActivity so they appear in Patient Activity Logs
    if (newStatus === 'administered') {
      let resolvedAdmissionId = schedule.admission_id;
      if (!resolvedAdmissionId) {
        const activeAdm = await Admission.findOne({
          where: { patient_id: schedule.patient_id, status: { [Op.in]: ['admitted', 'pending_transfer'] } },
          order: [['admission_date', 'DESC']],
        });
        resolvedAdmissionId = activeAdm?.id || null;
      }

      if (resolvedAdmissionId) {
        const routeLower = String(itemRecord?.route || '').trim().toLowerCase();
        const nursingActivityType = (
          activityType === 'antibiotic_injection'
          || activityType === 'iv_medication'
          || activityType === 'im_sc_injection'
          || ['iv', 'im', 'sc'].includes(routeLower)
        )
          ? 'antibiotic_injection'
          : 'oral_medication';
        const medLabel = [itemRecord?.medication_name, itemRecord?.dosage].filter(Boolean).join(' ') || 'Prescribed Medication';

        await NursingActivity.create({
          admission_id: resolvedAdmissionId,
          patient_id: schedule.patient_id,
          performed_by: administered_by,
          staff_role_context: req.user?.role === 'nurse' ? 'medication_nurse' : 'other',
          shift,
          activity_type: nursingActivityType,
          title: medLabel,
          details: {
            medication: medLabel,
            route_or_site: itemRecord?.route ? String(itemRecord.route).replace('_', ' ').toUpperCase() : 'ORAL',
            verified_via: req.body.qr_scan_reference || 'QR Scan',
          },
          notes: req.body.notes || 'Administered via QR scan',
          performed_at: administered_at,
        });

        try {
          const io = getIo();
          if (io) io.emit('nursing_activity:created', { admission_id: resolvedAdmissionId, timestamp: administered_at });
        } catch (_) {}
      }
    }

    await AuditLog.create({
      user_id: req.user.id,
      action: 'dose_administered',
      entity_type: 'medication_schedule',
      entity_id: schedule.id,
      details: { patient_id: schedule.patient_id },
      ip_address: req.ip,
    });

    const fullSchedule = await MedicationSchedule.findByPk(schedule.id, {
      include: [
        { model: PrescriptionItem, as: 'prescriptionItem', attributes: ['medication_name', 'dosage'] },
        { model: Patient, as: 'patient', attributes: ['first_name', 'last_name'] },
      ],
    });
    await notifyInfoDesk({
      type: 'alert',
      title: 'Medication administered',
      message: `${fullSchedule?.patient?.first_name || 'Patient'} ${fullSchedule?.patient?.last_name || ''} received ${fullSchedule?.prescriptionItem?.medication_name || 'a scheduled medication'}.`,
      priority: 'low',
      related_schedule_id: schedule.id,
      related_prescription_id: schedule.prescription_id,
      related_admission_id: schedule.admission_id,
    });

    if (newStatus === 'administered') {
      await checkAndQueuePrescriptionCompletionFollowup(schedule, {
        performedById: req.user.id,
        ipAddress: req.ip,
      });
    }

    emitScheduleSync(schedule);
    res.json({ success: true, message: 'Dose administered.', data: schedule });
  } catch (error) { next(error); }
};

exports.confirm = async (req, res, next) => {
  try {
    const schedule = await MedicationSchedule.findByPk(req.params.id);
    if (!schedule) return res.status(404).json({ success: false, message: 'Schedule not found.' });

    const patient = await Patient.findOne({ where: { user_id: req.user.id } });
    if (!patient || patient.id !== schedule.patient_id) {
      return res.status(403).json({ success: false, message: 'You can only confirm your own medication.' });
    }
    if (schedule.status === 'completed' || schedule.status === 'administered') {
      return res.status(400).json({ success: false, message: 'Already confirmed.' });
    }

    await schedule.update({ status: 'completed', administered_by: req.user.id, administered_at: new Date() });

    await MedicationLog.create({
      schedule_id: schedule.id,
      patient_id: schedule.patient_id,
      action: 'confirmed',
      performed_by: req.user.id,
      notes: 'Patient self-confirmed via app',
    });

    // Notify info desk of patient's home dose confirmation
    const prescriptionItem = await PrescriptionItem.findByPk(schedule.prescription_item_id);
    await notifyInfoDesk({
      type: 'alert',
      title: 'Patient confirmed medication',
      message: `${patient.first_name} ${patient.last_name} confirmed taking ${prescriptionItem?.medication_name || 'medication'} at home.`,
      priority: 'low',
      related_schedule_id: schedule.id,
      related_prescription_id: schedule.prescription_id,
    });

    emitScheduleSync(schedule);
    res.json({ success: true, message: 'Dose confirmed.', data: schedule });
  } catch (error) { next(error); }
};

exports.unconfirm = async (req, res, next) => {
  try {
    const schedule = await MedicationSchedule.findByPk(req.params.id);
    if (!schedule) return res.status(404).json({ success: false, message: 'Schedule not found.' });

    const patient = await Patient.findOne({ where: { user_id: req.user.id } });
    if (!patient || patient.id !== schedule.patient_id) {
      return res.status(403).json({ success: false, message: 'You can only modify your own medication.' });
    }

    await schedule.update({ status: 'pending', administered_by: null, administered_at: null });
    await MedicationLog.destroy({ where: { schedule_id: schedule.id, action: 'confirmed' } });
    emitScheduleSync(schedule);
    res.json({ success: true, message: 'Confirmation cancelled.', data: schedule });
  } catch (error) { next(error); }
};

exports.skip = async (req, res, next) => {
  try {
    const schedule = await MedicationSchedule.findByPk(req.params.id);
    if (!schedule) return res.status(404).json({ success: false, message: 'Schedule not found.' });

    await schedule.update({ status: 'skipped', notes: req.body.notes });

    await MedicationLog.create({
      schedule_id: schedule.id,
      patient_id: schedule.patient_id,
      action: 'skipped',
      performed_by: req.user.id,
      notes: req.body.notes,
    });

    emitScheduleSync(schedule);
    res.json({ success: true, message: 'Dose skipped.', data: schedule });
  } catch (error) { next(error); }
};

exports.triggerAutoIntake = async (req, res, next) => {
  try {
    const { processPatientIntakes, isAutoIntakeEnabled } = require('../cron/patientIntakeWorker');
    if (!isAutoIntakeEnabled()) {
      return res.status(410).json({
        success: false,
        message: 'Automatic dose confirmation is disabled via ENABLE_AUTO_INTAKE=false.',
      });
    }
    const result = await processPatientIntakes();
    res.json({ success: true, message: 'Real-time patient intake evaluated successfully.', data: result });
  } catch (error) { next(error); }
};
