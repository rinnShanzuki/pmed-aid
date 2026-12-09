const { Op } = require('sequelize');
const {
  Admission,
  Prescription,
  MedicationSchedule,
  Consultation,
  Patient,
  AuditLog,
} = require('../models');
const { createNotification } = require('./notificationHelper');
const { getIo } = require('../socket');

/**
 * Checks whether an administered inpatient dose completed all pending schedules
 * for the patient's active admission (`in_hospital` prescriptions). If so and no
 * open consultation (`waiting` / `in_session`) exists for that admission, queues
 * an `inpatient_followup` consultation for the attending doctor.
 */
async function checkAndQueuePrescriptionCompletionFollowup(schedule, { performedById = null, ipAddress = null } = {}) {
  try {
    if (!schedule || !schedule.patient_id) return null;

    let admission = schedule.admission_id
      ? await Admission.findByPk(schedule.admission_id)
      : null;
    if (!admission) {
      admission = await Admission.findOne({
        where: { patient_id: schedule.patient_id, status: 'admitted' },
        order: [['admission_date', 'DESC']],
      });
    }

    if (!admission || admission.status !== 'admitted') return null;

    const prescription = schedule.prescription_id
      ? await Prescription.findByPk(schedule.prescription_id)
      : null;
    if (!prescription || prescription.type !== 'in_hospital') return null;

    const [remainingRxPending, remainingAdmPending] = await Promise.all([
      MedicationSchedule.count({
        where: { prescription_id: prescription.id, status: 'pending' },
      }),
      MedicationSchedule.count({
        where: { admission_id: admission.id, status: 'pending' },
      }),
    ]);

    if (remainingRxPending > 0 || remainingAdmPending > 0) {
      return null;
    }

    const alreadyProcessed = await AuditLog.findOne({
      where: {
        action: 'prescription_completion_followup_checked',
        entity_type: 'prescription',
        entity_id: prescription.id,
      },
    });
    if (alreadyProcessed) return null;

    const targetDoctorId = admission.attending_doctor_id || prescription.doctor_id;
    if (!targetDoctorId) return null;

    const patient = await Patient.findByPk(admission.patient_id, {
      attributes: ['id', 'first_name', 'last_name'],
    });
    const patientName = patient
      ? `${patient.first_name || ''} ${patient.last_name || ''}`.trim()
      : `Patient #${admission.patient_id}`;

    const existingOpen = await Consultation.findOne({
      where: {
        admission_id: admission.id,
        status: { [Op.in]: ['waiting', 'in_session'] },
      },
      order: [['created_at', 'DESC']],
    });

    let createdFollowup = null;

    if (!existingOpen) {
      const latestConsult = await Consultation.findOne({
        where: { admission_id: admission.id },
        order: [['created_at', 'DESC']],
      });

      createdFollowup = await Consultation.create({
        patient_id: admission.patient_id,
        doctor_id: targetDoctorId,
        admission_id: admission.id,
        consultation_type: 'inpatient_followup',
        admitting_diagnosis: admission.diagnosis || null,
        diagnosis: admission.diagnosis || null,
        treatment_plan: admission.treatment_plan || latestConsult?.treatment_plan || null,
        progress_notes: admission.progress_notes || latestConsult?.progress_notes || null,
        chief_complaint: latestConsult?.chief_complaint || null,
        vital_signs: latestConsult?.vital_signs || null,
        scheduled_time: new Date(),
        status: 'waiting',
        notes: `Inpatient Prescription (#${prescription.id}) completed all scheduled doses. Reassess for follow-up orders, prescription renewal, or discharge.`,
      });

      await AuditLog.create({
        user_id: performedById || targetDoctorId,
        action: 'followup_consultation_auto_queued',
        entity_type: 'consultation',
        entity_id: createdFollowup.id,
        details: {
          patient_id: admission.patient_id,
          admission_id: admission.id,
          prescription_id: prescription.id,
        },
        ip_address: ipAddress,
      });

      await createNotification({
        user_id: targetDoctorId,
        type: 'alert',
        title: '24-Hr Regimen Complete — Follow-Up Queued',
        message: `${patientName} completed all scheduled doses for Rx #${prescription.id}. A follow-up ward consultation has been added to your queue.`,
        priority: 'high',
        related_consultation_id: createdFollowup.id,
        related_prescription_id: prescription.id,
        related_admission_id: admission.id,
      });

      try {
        const io = getIo();
        if (io) {
          io.emit('consultation:created', {
            consultation: {
              id: createdFollowup.id,
              admission_id: admission.id,
              patient_id: admission.patient_id,
            },
            timestamp: new Date(),
          });
        }
      } catch (_) {}
    } else {
      await createNotification({
        user_id: targetDoctorId,
        type: 'alert',
        title: '24-Hr Prescription Doses Completed',
        message: `${patientName} completed all scheduled doses for Rx #${prescription.id}. Consultation #${existingOpen.id} is waiting in your queue for reassessment or next orders.`,
        priority: 'high',
        related_consultation_id: existingOpen.id,
        related_prescription_id: prescription.id,
        related_admission_id: admission.id,
      });
    }

    await AuditLog.create({
      user_id: performedById || targetDoctorId,
      action: 'prescription_completion_followup_checked',
      entity_type: 'prescription',
      entity_id: prescription.id,
      details: {
        admission_id: admission.id,
        queued_consultation_id: createdFollowup?.id || null,
        existing_open_consultation_id: existingOpen?.id || null,
      },
      ip_address: ipAddress,
    });

    return { createdFollowup, existingOpen };
  } catch (err) {
    console.error('[FollowupHelper Error]:', err);
    return null;
  }
}

module.exports = {
  checkAndQueuePrescriptionCompletionFollowup,
};
