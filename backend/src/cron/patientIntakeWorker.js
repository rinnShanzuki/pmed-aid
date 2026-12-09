const { Op } = require('sequelize');
const {
  MedicationSchedule,
  MedicationLog,
  Patient,
  User,
  PrescriptionItem,
  Admission,
  Room,
  QrCode,
  AuditLog,
  Notification,
  NursingActivity
} = require('../models');
const { notifyInfoDesk } = require('../utils/notificationHelper');
const { getManilaShift, classifyMedicationActivity } = require('../utils/shiftHelper');
const { checkAndQueuePrescriptionCompletionFollowup } = require('../utils/followupHelper');
const { getIo } = require('../socket');

function isAutoIntakeEnabled() {
  return String(process.env.ENABLE_AUTO_INTAKE ?? 'true').toLowerCase() !== 'false';
}

function extractBirthdayParts(dateOfBirth, fallbackId = 1) {
  const raw = dateOfBirth ? String(dateOfBirth).trim() : '';
  const m = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) {
    return {
      yy: m[1].slice(-2),
      mm: m[2],
      dd: m[3],
      mmdd: `${m[2]}${m[3]}`,
    };
  }
  const d = dateOfBirth ? new Date(dateOfBirth) : null;
  if (d && !Number.isNaN(d.getTime())) {
    const yy = String(d.getUTCFullYear()).slice(-2);
    const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(d.getUTCDate()).padStart(2, '0');
    return { yy, mm, dd, mmdd: `${mm}${dd}` };
  }
  const dd = String((fallbackId % 28) + 1).padStart(2, '0');
  const mm = String((fallbackId % 12) + 1).padStart(2, '0');
  const yy = String(80 + (fallbackId % 20)).slice(-2);
  return { yy, mm, dd, mmdd: `${mm}${dd}` };
}

function buildPatientEmailCandidates(firstName, lastName, dateOfBirth, patientId = 1) {
  const cleanFirst = String(firstName || 'patient').toLowerCase().replace(/[^a-z0-9]/g, '') || 'patient';
  const cleanLast = String(lastName || 'user').toLowerCase().replace(/[^a-z0-9]/g, '') || 'user';
  const { yy, dd, mmdd } = extractBirthdayParts(dateOfBirth, patientId);

  const formats = [
    `${cleanFirst}.${cleanLast}@gmail.com`,
    `${cleanFirst}${cleanLast}${mmdd}@gmail.com`,
    `${cleanLast}${cleanFirst}${dd}@gmail.com`,
    `${cleanLast}_${cleanFirst}${yy}@gmail.com`,
  ];

  const startIdx = Math.max(0, (Number(patientId) || 1) - 1) % formats.length;
  const ordered = [
    ...formats.slice(startIdx),
    ...formats.slice(0, startIdx),
    `${cleanFirst}.${cleanLast}${patientId}@gmail.com`,
  ];
  return [...new Set(ordered)];
}

/**
 * Ensures the patient has a linked User account.
 * If not, provisions a standard patient login account and binds it.
 */
async function ensurePatientUser(patient) {
  if (patient.user_id) {
    const existing = await User.findByPk(patient.user_id);
    if (existing) return existing;
  }

  // Check if patient is aged 15 or below
  let isMinor = false;
  if (patient.age !== null && patient.age !== undefined) {
    isMinor = patient.age <= 15;
  } else if (patient.date_of_birth) {
    const dob = new Date(patient.date_of_birth);
    const age = Math.abs(new Date(Date.now() - dob.getTime()).getUTCFullYear() - 1970);
    isMinor = age <= 15;
  }

  // If aged 15 or below, account is registered under parent/guardian
  const parentFirstNames = ['Maria', 'Elena', 'Carmen', 'Teresa', 'Roberto', 'Eduardo'];
  const userFirstName = isMinor
    ? parentFirstNames[(patient.id || 0) % parentFirstNames.length]
    : (patient.first_name || 'Patient');
  const userLastName = patient.last_name || '';

  const candidates = buildPatientEmailCandidates(userFirstName, userLastName, patient.date_of_birth, patient.id || 1);
  let email = candidates[0];
  let user = null;

  for (const candidate of candidates) {
    const found = await User.findOne({ where: { email: candidate } });
    if (!found) {
      email = candidate;
      user = null;
      break;
    }
    if (found.id === patient.user_id) {
      email = candidate;
      user = found;
      break;
    }
  }

  if (!user) {
    user = await User.create({
      email,
      password: 'Patient123!',
      first_name: userFirstName,
      last_name: userLastName,
      role: 'patient',
      is_active: true,
    });
    console.log(`[AutoIntake] 👤 Provisioned ${isMinor ? 'parent' : 'patient'} account: ${email} (Password: Patient123!) for patient #${patient.id} ${patient.first_name} ${patient.last_name}`);
  }

  await patient.update({ user_id: user.id });
  return user;
}

/**
 * Real-time Intake Engine:
 * Scans for pending doses whose scheduled_time is now or earlier today,
 * and confirms them realistically as if the patient confirmed via the app.
 */
async function processPatientIntakes() {
  if (!isAutoIntakeEnabled()) {
    return { processed: 0, disabled: true };
  }

  try {
    const now = new Date();

    // Query pending schedules where scheduled_time <= now
    const dueSchedules = await MedicationSchedule.findAll({
      where: {
        status: 'pending',
        scheduled_time: {
          [Op.lte]: now,
        },
      },
      include: [
        { model: Patient, as: 'patient' },
        { model: PrescriptionItem, as: 'prescriptionItem', attributes: ['id', 'medication_name', 'dosage', 'route'] },
        {
          model: Admission,
          as: 'admission',
          include: [
            { model: Room, as: 'room' },
            { model: User, as: 'assignedNurse' },
          ]
        }
      ],
      order: [['scheduled_time', 'ASC']],
      limit: 100,
    });

    if (dueSchedules.length === 0) return { processed: 0 };

    let confirmedCount = 0;

    for (const schedule of dueSchedules) {
      const patient = schedule.patient;
      if (!patient) continue;

      const isAdmitted = Boolean(schedule.admission_id && schedule.admission);
      const medName = schedule.prescriptionItem?.medication_name || 'scheduled medication';

      // Calculate realistic administration time (with 2-8 minutes natural jitter)
      const schedTime = new Date(schedule.scheduled_time);
      const diffMs = now.getTime() - schedTime.getTime();
      const jitterMs = (Math.floor(Math.random() * 7) + 2) * 60000;
      let takenAt = new Date(schedTime.getTime() + jitterMs);
      if (takenAt > now || diffMs < jitterMs) {
        takenAt = now;
      }

      if (isAdmitted) {
        // ── 1. INPATIENT MEDICATION: BEDSIDE QR CODE SCAN BY ASSIGNED NURSE ──
        let inHospitalQr = await QrCode.findOne({
          where: {
            patient_id: patient.id,
            admission_id: schedule.admission_id,
            type: 'in_hospital',
            status: 'active'
          }
        });

        if (!inHospitalQr) {
          inHospitalQr = await QrCode.create({
            patient_id: patient.id,
            admission_id: schedule.admission_id,
            prescription_id: schedule.prescription_id,
            type: 'in_hospital',
            status: 'active'
          });
        }

        let nurse = schedule.admission.assignedNurse;
        let nurseId = schedule.admission.assigned_nurse_id;

        if (!nurse || !nurseId) {
          const availableNurse = await User.findOne({ where: { role: 'nurse', is_active: true } });
          if (availableNurse) {
            nurse = availableNurse;
            nurseId = availableNurse.id;
            await schedule.admission.update({ assigned_nurse_id: nurseId });
          }
        }

        const nurseName = nurse ? `${nurse.first_name} ${nurse.last_name}` : 'Ward Nurse';
        const roomName = schedule.admission.room?.room_number ? `Room ${schedule.admission.room.room_number}` : 'Inpatient Ward';
        const classified = classifyMedicationActivity(schedule.prescriptionItem);
        const shift = getManilaShift(takenAt);

        await schedule.update({
          status: 'administered',
          administered_by: nurseId,
          administered_at: takenAt,
          notes: `Administered by Nurse ${nurseName} via bedside QR scan`,
          qr_scan_reference: inHospitalQr.code
        });

        await MedicationLog.create({
          schedule_id: schedule.id,
          patient_id: patient.id,
          action: 'administered',
          activity_type: classified,
          shift,
          performed_by: nurseId,
          notes: `Bedside QR verified. Administered by Nurse ${nurseName} (${roomName})`
        });

        const routeLower = String(schedule.prescriptionItem?.route || '').trim().toLowerCase();
        const nursingActivityType = (
          classified === 'antibiotic_injection'
          || classified === 'iv_medication'
          || classified === 'im_sc_injection'
          || ['iv', 'im', 'sc'].includes(routeLower)
        )
          ? 'antibiotic_injection'
          : 'oral_medication';
        const medLabel = [schedule.prescriptionItem?.medication_name, schedule.prescriptionItem?.dosage].filter(Boolean).join(' ') || medName;

        await NursingActivity.create({
          admission_id: schedule.admission_id,
          patient_id: patient.id,
          performed_by: nurseId,
          staff_role_context: 'medication_nurse',
          shift,
          activity_type: nursingActivityType,
          title: medLabel,
          details: {
            medication: medLabel,
            route_or_site: schedule.prescriptionItem?.route ? String(schedule.prescriptionItem.route).replace('_', ' ').toUpperCase() : 'ORAL',
            verified_via: inHospitalQr.code,
          },
          notes: `Bedside QR verified. Administered by Nurse ${nurseName} (${roomName})`,
          performed_at: takenAt,
        });

        if (AuditLog) {
          try {
            await AuditLog.create({
              user_id: nurseId,
              action: 'dose_administered',
              entity_type: 'medication_schedule',
              entity_id: schedule.id,
              details: { patient_id: patient.id, room: roomName, qr_code: inHospitalQr.code },
              created_at: takenAt
            });
          } catch (_) {}
        }

        await inHospitalQr.update({
          last_scan_date: takenAt,
          first_scan_date: inHospitalQr.first_scan_date || takenAt
        });

        const existingInpatientNotif = await Notification.findOne({
          where: { related_schedule_id: schedule.id }
        });
        if (!existingInpatientNotif) {
          await notifyInfoDesk({
            type: 'alert',
            title: 'Inpatient Medication Administered',
            message: `Nurse ${nurseName} administered ${medName} to ${patient.first_name} ${patient.last_name} in ${roomName} via bedside QR scan.`,
            priority: 'low',
            related_schedule_id: schedule.id,
            related_prescription_id: schedule.prescription_id,
            related_admission_id: schedule.admission_id,
          });
        }

        try {
          const io = getIo();
          if (io) {
            io.emit('schedule:updated', {
              id: schedule.id,
              status: 'administered',
              patient_id: patient.id,
              admission_id: schedule.admission_id,
              administered_at: takenAt,
              medication_name: medName,
              administered_by_name: `Nurse ${nurseName}`
            });
            io.emit('nursing_activity:created', {
              admission_id: schedule.admission_id,
              timestamp: takenAt,
            });
          }
        } catch (_) {}

        await checkAndQueuePrescriptionCompletionFollowup(schedule, {
          performedById: nurseId,
        });

        console.log(`[AutoIntake] 💉 Nurse ${nurseName} administered dose #${schedule.id} (${medName}) to ${patient.first_name} ${patient.last_name} in ${roomName} via QR scan`);
        confirmedCount++;

      } else {
        // ── 2. POST-DISCHARGE / HOME MEDICATION: PATIENT SELF-CONFIRMATION VIA MOBILE APP ──
        const user = await ensurePatientUser(patient);

        await schedule.update({
          status: 'completed',
          administered_by: user.id,
          administered_at: takenAt,
          notes: 'Confirmed by patient via mobile app',
        });

        await MedicationLog.create({
          schedule_id: schedule.id,
          patient_id: patient.id,
          action: 'confirmed',
          performed_by: user.id,
          notes: 'Patient self-confirmed via mobile app',
        });

        const existingOutpatientNotif = await Notification.findOne({
          where: { related_schedule_id: schedule.id }
        });
        if (!existingOutpatientNotif) {
          await notifyInfoDesk({
            type: 'alert',
            title: 'Medication Confirmed by Patient',
            message: `${patient.first_name} ${patient.last_name} confirmed taking ${medName} at ${takenAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.`,
            priority: 'low',
            related_schedule_id: schedule.id,
            related_prescription_id: schedule.prescription_id,
          });
        }

        try {
          const io = getIo();
          if (io) {
            io.emit('schedule:updated', {
              id: schedule.id,
              status: 'completed',
              patient_id: patient.id,
              administered_at: takenAt,
              medication_name: medName,
            });
          }
        } catch (_) {}

        console.log(`[AutoIntake] 📱 Confirmed post-discharge dose #${schedule.id} (${medName}) for ${patient.first_name} ${patient.last_name} via mobile app`);
        confirmedCount++;
      }
    }

    return { processed: confirmedCount };
  } catch (error) {
    console.error('[AutoIntake Worker Error]:', error);
    return { error: error.message };
  }
}

/**
 * Starts the background loop: runs immediately, then checks every 30 seconds.
 */
function startIntakeWorker() {
  if (!isAutoIntakeEnabled()) {
    console.log('⏸️ Real-Time Patient Intake Engine disabled via ENABLE_AUTO_INTAKE=false.');
    return null;
  }
  console.log('⚡ Real-Time Patient Intake Engine active (monitoring every 30 seconds)...');
  processPatientIntakes();
  return setInterval(processPatientIntakes, 30000);
}

module.exports = {
  startIntakeWorker,
  processPatientIntakes,
  isAutoIntakeEnabled,
  buildPatientEmailCandidates,
  extractBirthdayParts,
};
