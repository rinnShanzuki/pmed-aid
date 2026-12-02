const { Op } = require('sequelize');
const { Prescription, PrescriptionItem, MedicationSchedule, Admission, Notification, User, Patient } = require('../models');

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
    }

    // Run prescription lifecycle check after evaluating adherence
    await checkPrescriptionLifecycles();
  } catch (error) {
    console.error('[AdherenceMonitor] Error running check:', error);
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
