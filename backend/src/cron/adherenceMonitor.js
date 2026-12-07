const { Op } = require('sequelize');
const { Prescription, PrescriptionItem, MedicationSchedule, Admission, Notification, User, Patient } = require('../models');
const { invalidateRiskCache } = require('../ml/riskScorer');

let getIo;
try {
  getIo = require('../socket').getIo;
} catch (e) {
  getIo = () => null;
}

/**
 * 1. Check for missed medication schedules
 */
async function checkAdherence() {
  try {
    const thirtyMinsAgo = new Date(Date.now() - 30 * 60000);

    // Find all pending schedules that were due more than 30 minutes ago
    const overdueSchedules = await MedicationSchedule.findAll({
      where: {
        status: 'pending',
        scheduled_time: {
          [Op.lt]: thirtyMinsAgo
        }
      },
      include: [
        {
          model: Admission,
          as: 'admission',
          include: [
            { model: Patient, as: 'patient' },
            { model: User, as: 'assignedNurse' },
            { model: User, as: 'doctor' } // attending doctor
          ]
        }
      ]
    });

    if (overdueSchedules.length > 0) {
      for (const schedule of overdueSchedules) {
        // Mark as missed
        schedule.status = 'missed';
        await schedule.save();

        const admission = schedule.admission;
        if (!admission) continue;

        const patientName = `${admission.patient?.first_name} ${admission.patient?.last_name}`;
        const title = `Missed Medication Alert`;
        const message = `Dose for ${schedule.medication_name} scheduled at ${new Date(schedule.scheduled_time).toLocaleTimeString()} was missed for patient ${patientName}.`;

        const notificationsToCreate = [];

        // Notify Assigned Nurse
        if (admission.assigned_nurse_id) {
          notificationsToCreate.push({
            user_id: admission.assigned_nurse_id,
            type: 'missed_dose',
            title: title,
            message: message,
            priority: 'high',
            related_schedule_id: schedule.id,
            related_admission_id: admission.id
          });
        }

        // Notify Info Desk
        const infoDesks = await User.findAll({ where: { role: 'info_desk' }, attributes: ['id'] });
        for (const desk of infoDesks) {
          notificationsToCreate.push({
            user_id: desk.id,
            type: 'alert',
            title: `Escalation: ${title}`,
            message: message,
            priority: 'high',
            related_schedule_id: schedule.id,
            related_admission_id: admission.id
          });
        }

        if (notificationsToCreate.length > 0) {
          await Notification.bulkCreate(notificationsToCreate);
        }
      }

      invalidateRiskCache();
      try {
        const io = getIo ? getIo() : null;
        if (io) {
          io.emit('schedule:updated', { reason: 'missed_sweep', count: overdueSchedules.length, timestamp: new Date() });
        }
      } catch (_) {}
    }

    // Run proactive pre-miss warning for high-risk patients due in the next 30 mins
    await checkProactivePreDoseRisks();

    // Run prescription lifecycle check after evaluating adherence
    await checkPrescriptionLifecycles();
  } catch (error) {
    console.error('[AdherenceMonitor] Error running check:', error);
  }
}

/**
 * Proactive Predictive Guard:
 * Flags pending doses due in the next 30 minutes when the patient has High/Critical
 * predicted non-adherence risk, warning staff BEFORE the dose becomes overdue.
 */
async function checkProactivePreDoseRisks() {
  try {
    const now = new Date();
    const thirtyMinsAhead = new Date(now.getTime() + 30 * 60000);

    const upcoming = await MedicationSchedule.findAll({
      where: {
        status: 'pending',
        scheduled_time: {
          [Op.gte]: now,
          [Op.lte]: thirtyMinsAhead,
        },
      },
      include: [
        { model: PrescriptionItem, as: 'prescriptionItem', attributes: ['medication_name', 'dosage'] },
        { model: Patient, as: 'patient', attributes: ['id', 'first_name', 'last_name'] },
        { model: Admission, as: 'admission', attributes: ['id', 'assigned_nurse_id', 'attending_doctor_id'] },
      ],
    });

    if (upcoming.length === 0) return;

    const { computeAllPatientRisks } = require('../ml/riskScorer');
    const riskData = await computeAllPatientRisks();
    const riskByPatient = new Map((riskData.patients || []).map((p) => [p.patientId, p]));
    const infoDesks = await User.findAll({ where: { role: 'info_desk' }, attributes: ['id'] });

    for (const schedule of upcoming) {
      const risk = riskByPatient.get(schedule.patient_id);
      if (!risk || (risk.riskTier !== 'critical' && risk.riskTier !== 'high')) continue;

      const existing = await Notification.findOne({
        where: {
          related_schedule_id: schedule.id,
          title: { [Op.like]: 'Pre-Dose Risk Alert%' },
        },
      });
      if (existing) continue;

      const patientName = schedule.patient ? `${schedule.patient.first_name} ${schedule.patient.last_name}` : risk.patientName;
      const medName = schedule.prescriptionItem?.medication_name || 'scheduled medication';
      const minsLeft = Math.max(1, Math.round((new Date(schedule.scheduled_time).getTime() - now.getTime()) / 60000));
      const title = `Pre-Dose Risk Alert (${risk.nonAdherenceRisk}% Risk)`;
      const message = `${patientName} has a high non-adherence risk (${risk.nonAdherenceRisk}%) for ${medName} due in ${minsLeft}m. Drivers: ${risk.riskFactors.slice(0, 2).join(', ')}.`;

      const notificationsToCreate = [];
      if (schedule.admission?.assigned_nurse_id) {
        notificationsToCreate.push({
          user_id: schedule.admission.assigned_nurse_id,
          type: 'alert',
          title,
          message,
          priority: 'high',
          related_schedule_id: schedule.id,
          related_admission_id: schedule.admission.id,
        });
      }
      if (schedule.admission?.attending_doctor_id && risk.riskTier === 'critical') {
        notificationsToCreate.push({
          user_id: schedule.admission.attending_doctor_id,
          type: 'alert',
          title,
          message,
          priority: 'high',
          related_schedule_id: schedule.id,
          related_admission_id: schedule.admission.id,
        });
      }
      for (const desk of infoDesks) {
        notificationsToCreate.push({
          user_id: desk.id,
          type: 'alert',
          title,
          message,
          priority: 'high',
          related_schedule_id: schedule.id,
          related_admission_id: schedule.admission?.id || null,
        });
      }

      if (notificationsToCreate.length > 0) {
        await Notification.bulkCreate(notificationsToCreate);
      }

      try {
        const io = getIo();
        if (io) {
          io.emit('risk:pre_dose_alert', {
            scheduleId: schedule.id,
            patientId: schedule.patient_id,
            patientName,
            nonAdherenceRisk: risk.nonAdherenceRisk,
            riskTier: risk.riskTier,
            medicationName: medName,
            minutesUntilDue: minsLeft,
          });
        }
      } catch (_) {}
    }
  } catch (err) {
    console.error('[AdherenceMonitor] Proactive risk check warning:', err.message);
  }
}

/**
 * 2. Evaluate prescription and prescription item lifecycles
 * Automatically marks prescription items and parent prescriptions as 'completed'
 * when their duration has elapsed and all scheduled doses have concluded.
 */
async function checkPrescriptionLifecycles() {
  try {
    const now = new Date();

    // 1. Fetch all active prescription items with schedules and prescription
    const activeItems = await PrescriptionItem.findAll({
      where: { status: 'active' },
      include: [
        { model: MedicationSchedule, as: 'schedules' },
        { model: Prescription, as: 'prescription' }
      ]
    });

    for (const item of activeItems) {
      const schedules = item.schedules || [];
      
      let startDate = item.start_date;
      let endDate = item.end_date;

      if (!startDate || !endDate) {
        let minTime = null;
        let maxTime = null;
        if (schedules.length > 0) {
          const times = schedules.map(s => new Date(s.scheduled_time).getTime());
          minTime = new Date(Math.min(...times));
          maxTime = new Date(Math.max(...times));
        }

        const rxCreated = item.prescription ? new Date(item.prescription.createdAt || item.prescription.created_at || Date.now()) : new Date();
        startDate = minTime || rxCreated;

        let num = parseInt(item.duration, 10) || 1;
        let str = (item.duration || '').toLowerCase();
        let days = num;
        if (str.includes('month')) days = num * 30;
        else if (str.includes('week')) days = num * 7;
        else if (str.includes('day')) days = num;

        endDate = maxTime ? new Date(maxTime.getTime() + 60 * 60 * 1000) : new Date(startDate.getTime() + days * 24 * 60 * 60 * 1000);
        
        item.start_date = startDate;
        item.end_date = endDate;
        await item.save();
      }

      // Check if duration has passed and no future pending schedules remain
      const futurePending = schedules.filter(s => s.status === 'pending' && new Date(s.scheduled_time) >= now);
      const isPastEnd = now >= new Date(endDate);

      if (isPastEnd && futurePending.length === 0) {
        // Mark past pending schedules as missed if any remained
        const pastPending = schedules.filter(s => s.status === 'pending' && new Date(s.scheduled_time) < now);
        for (const s of pastPending) {
          s.status = 'missed';
          await s.save();
        }

        item.status = 'completed';
        await item.save();
        console.log(`[Lifecycle] PrescriptionItem #${item.id} (${item.medication_name}) completed.`);
      }
    }

    // 2. Fetch all active prescriptions to evaluate if all items are completed
    const activePrescriptions = await Prescription.findAll({
      where: { status: 'active' },
      include: [{ model: PrescriptionItem, as: 'items' }]
    });

    for (const rx of activePrescriptions) {
      const items = rx.items || [];
      if (items.length > 0 && items.every(it => it.status === 'completed' || it.status === 'discontinued')) {
        rx.status = 'completed';
        await rx.save();

        console.log(`[Lifecycle] Prescription #${rx.id} for Patient #${rx.patient_id} marked COMPLETED.`);

        try {
          const io = getIo ? getIo() : null;
          if (io) {
            io.emit('prescription:updated', { prescription: rx, timestamp: new Date() });
          }
        } catch (e) {
          // ignore socket errors in cron
        }
      }
    }
  } catch (error) {
    console.error('[AdherenceMonitor] Error in checkPrescriptionLifecycles:', error);
  }
}

// Start the monitor: run every 5 minutes
function startMonitor() {
  console.log('⏰ Adherence & Prescription Lifecycle Monitor started (runs every 5 mins)...');
  // Run immediately on start
  checkAdherence();
  // Then every 5 mins
  setInterval(checkAdherence, 5 * 60000);
}

module.exports = { startMonitor, checkAdherence, checkPrescriptionLifecycles };
