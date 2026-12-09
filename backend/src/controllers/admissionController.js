const { Admission, Patient, Room, Bed, User, QrCode, AuditLog, Prescription, PrescriptionItem, Consultation, MedicationSchedule, RoomTransfer, ExternalTransfer } = require('../models');
const { Op, validationResult } = (() => ({ Op: require('sequelize').Op, validationResult: require('express-validator').validationResult }))();
const { notifyInfoDesk } = require('../utils/notificationHelper');
const { syncRoomOccupancy } = require('../utils/roomSync');
const { resolveTodayDoctor } = require('./doctorScheduleController');
const { getIo } = require('../socket');
const { invalidateRiskCache } = require('../ml/riskScorer');

exports.create = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ success: false, errors: errors.array() });

    const { 
      patient_id, room_id, bed_id, assigned_nurse_id, notes, consultation_id, 
      treatment_plan, progress_notes, nurse_notes, final_diagnosis, condition_at_discharge, 
      discharge_summary, discharge_assessment, follow_up_date, follow_up_instructions,
      occupation, place_of_birth, religion, nationality, next_of_kin, relationship, emergency_contact_address,
      category_of_patient, admission_entry_type, watcher_count, oxygen_required, consent_signed, philhealth_nbb,
      refusal_reason, status: requestedStatus,
      side_drip, contraptions, special_endorsement
    } = req.body;

    let attending_doctor_id = req.body.attending_doctor_id;
    if (!attending_doctor_id) {
      const todayDoc = await resolveTodayDoctor();
      if (!todayDoc) {
        return res.status(400).json({ success: false, message: 'No attending physician is scheduled or on duty for today.' });
      }
      attending_doctor_id = todayDoc.id;
    }

    const admissionStatus = ['observation', 'admitted', 'refused'].includes(requestedStatus) ? requestedStatus : 'admitted';

    let resolvedRoom = null;
    let resolvedBed = null;

    if (admissionStatus === 'admitted') {
      resolvedRoom = await Room.findByPk(room_id);
      if (!resolvedRoom) return res.status(404).json({ success: false, message: 'Room not found.' });

      if (!resolvedRoom.is_flexible) {
        const activeBeds = await Bed.findAll({ where: { room_id: resolvedRoom.id, is_active: true }, order: [['id', 'ASC']] });
        if (bed_id) {
          resolvedBed = activeBeds.find((b) => String(b.id) === String(bed_id));
          if (!resolvedBed) return res.status(404).json({ success: false, message: 'Selected bed not found in this room.' });
          if (resolvedBed.is_occupied) return res.status(409).json({ success: false, message: 'Selected bed is already occupied.' });
        } else if (activeBeds.length > 0) {
          resolvedBed = activeBeds.find((b) => !b.is_occupied) || null;
          if (!resolvedBed) return res.status(409).json({ success: false, message: 'All beds in this room are currently occupied.' });
        } else if (resolvedRoom.is_occupied) {
          return res.status(409).json({ success: false, message: 'Room is already occupied.' });
        }

        if (resolvedBed) {
          await resolvedBed.update({ is_occupied: true });
          await syncRoomOccupancy(resolvedRoom.id);
        } else {
          await resolvedRoom.update({ is_occupied: true });
        }
      }
    }

    const admission = await Admission.create({
      patient_id,
      room_id: resolvedRoom ? resolvedRoom.id : (room_id || null),
      bed_id: resolvedBed ? resolvedBed.id : null,
      admitted_by: req.user.id,
      attending_doctor_id,
      assigned_nurse_id: assigned_nurse_id || null,
      admission_date: req.body.admission_date || new Date(),
      status: admissionStatus,
      admission_entry_type: admission_entry_type || 'er_standard',
      watcher_count: watcher_count ? parseInt(watcher_count, 10) : 1,
      oxygen_required: Boolean(oxygen_required),
      consent_signed: consent_signed !== undefined ? Boolean(consent_signed) : true,
      philhealth_nbb: Boolean(philhealth_nbb),
      refusal_reason: refusal_reason || null,
      notes,
      treatment_plan,
      progress_notes,
      nurse_notes,
      final_diagnosis,
      condition_at_discharge,
      discharge_summary,
      discharge_assessment,
      follow_up_date,
      follow_up_instructions,
      occupation: occupation || null,
      place_of_birth: place_of_birth || null,
      religion: religion || null,
      nationality: nationality || 'Filipino',
      next_of_kin: next_of_kin || null,
      relationship: relationship || null,
      emergency_contact_address: emergency_contact_address || null,
      category_of_patient: category_of_patient || null,
      side_drip: side_drip || null,
      contraptions: contraptions || null,
      special_endorsement: special_endorsement || null
    });

    if (consultation_id) {
      const consultation = await Consultation.findByPk(consultation_id);
      if (consultation) {
        await consultation.update({ admission_id: admission.id, status: 'admitted' });
        if (consultation.diagnosis) {
          await admission.update({ diagnosis: consultation.diagnosis });
        }
      }

      // Link any prescriptions, QR codes, and schedules created during this consultation to the new admission
      const consultationRxs = await Prescription.findAll({
        where: { consultation_id },
        attributes: ['id'],
      });
      await Prescription.update(
        { admission_id: admission.id },
        { where: { consultation_id } }
      );
      await QrCode.update(
        { admission_id: admission.id },
        { where: { consultation_id } }
      );
      if (consultationRxs.length > 0) {
        const rxIds = consultationRxs.map((r) => r.id);
        await MedicationSchedule.update(
          { admission_id: admission.id },
          { where: { prescription_id: { [Op.in]: rxIds }, admission_id: null } }
        );
      }

      // Option 2 Flow: Create the initial Inpatient Ward consultation after admission approval
      // so the next consultation opened by the doctor starts with History & Physical Exam + ROS + Orders.
      await Consultation.create({
        patient_id,
        doctor_id: attending_doctor_id,
        admission_id: admission.id,
        referring_doctor_id: consultation ? consultation.doctor_id : null,
        consultation_type: 'inpatient_initial',
        chief_complaint: consultation?.chief_complaint || null,
        vital_signs: consultation?.vital_signs || null,
        admitting_diagnosis: consultation?.diagnosis || null,
        notes: consultation?.doctor_notes || 'Patient admitted. Complete History & Physical Examination, Review of System, and Admission Orders.'
      });
    } else {
      // Direct Admission (no prior consultation)
      await Consultation.create({
        patient_id,
        doctor_id: attending_doctor_id,
        admission_id: admission.id,
        consultation_type: 'inpatient_initial',
        status: 'waiting',
        notes: notes || 'Direct admission to room. Initial inpatient assessment required.'
      });
    }

    // Link any unlinked in-hospital prescriptions and their schedules for this patient
    const unlinkedHospitalRx = await Prescription.findAll({
      where: { patient_id, admission_id: null, type: 'in_hospital' },
      attributes: ['id'],
    });
    if (unlinkedHospitalRx.length > 0) {
      const rxIds = unlinkedHospitalRx.map(r => r.id);
      await Prescription.update(
        { admission_id: admission.id },
        { where: { id: { [Op.in]: rxIds } } }
      );
      await MedicationSchedule.update(
        { admission_id: admission.id },
        { where: { prescription_id: { [Op.in]: rxIds }, admission_id: null } }
      );
    }

    // Update patient status and demographic admission details
    const nextPatientType = admissionStatus === 'admitted' ? 'admitted' : admissionStatus === 'observation' ? 'pending_admission' : 'none';
    await Patient.update({ 
      patient_type: nextPatientType,
      ...(occupation && { occupation }),
      ...(place_of_birth && { place_of_birth }),
      ...(religion && { religion }),
      ...(nationality && { nationality }),
      ...(next_of_kin && { next_of_kin }),
      ...(relationship && { relationship }),
      ...(emergency_contact_address && { emergency_contact_address }),
      ...(category_of_patient && { category_of_patient }),
    }, { where: { id: patient_id } });

    const patRecord = await Patient.findByPk(patient_id, { attributes: ['id', 'first_name', 'last_name', 'user_id'] });
    const hospitalRxCount = await Prescription.count({
      where: { admission_id: admission.id, type: 'in_hospital' },
    });
    const hasHospitalRx = hospitalRxCount > 0;

    // Auto-generate or bind single in-hospital QR code for admitted patients (avoid duplicates)
    if (admissionStatus === 'admitted') {
      const existingHospitalQr = await QrCode.findOne({
        where: {
          patient_id,
          type: 'in_hospital',
          status: { [Op.ne]: 'inactive' },
          [Op.or]: [
            { admission_id: admission.id },
            { admission_id: null },
          ],
        },
        order: [['created_at', 'DESC']],
      });

      const boundAttrs = hasHospitalRx
        ? {
            status: 'bound',
            bound_at: new Date(),
            ...(patRecord?.user_id ? { bound_user_id: patRecord.user_id } : {}),
          }
        : {};

      if (existingHospitalQr) {
        await existingHospitalQr.update({
          admission_id: admission.id,
          ...(!existingHospitalQr.prescription_id && unlinkedHospitalRx[0]?.id
            ? { prescription_id: unlinkedHospitalRx[0].id }
            : {}),
          ...boundAttrs,
        });
      } else {
        await QrCode.create({
          patient_id,
          admission_id: admission.id,
          prescription_id: unlinkedHospitalRx[0]?.id || null,
          type: 'in_hospital',
          ...(hasHospitalRx
            ? {
                status: 'bound',
                bound_at: new Date(),
                bound_user_id: patRecord?.user_id || null,
              }
            : { status: 'active' }),
        });
      }
    }

    if (oxygen_required && resolvedRoom) {
      await notifyInfoDesk({
        type: 'alert',
        title: 'Oxygen Preparation Required',
        message: `Prepare oxygen supply in ${resolvedRoom.room_number}${resolvedBed ? ` (${resolvedBed.bed_number})` : ''} for ${patRecord ? `${patRecord.first_name} ${patRecord.last_name}` : 'incoming patient'}.`,
        priority: 'high',
        related_admission_id: admission.id,
      });
    }

    await AuditLog.create({
      user_id: req.user.id,
      action: admissionStatus === 'refused' ? 'admission_refused' : admissionStatus === 'observation' ? 'patient_observation' : 'patient_admitted',
      entity_type: 'admission',
      entity_id: admission.id,
      details: { patient_id, room_id: resolvedRoom?.id || null, bed_id: resolvedBed?.id || null, status: admissionStatus },
      ip_address: req.ip,
    });

    const full = await Admission.findByPk(admission.id, {
      include: [
        { model: Patient, as: 'patient' },
        { model: Room, as: 'room' },
        { model: Bed, as: 'bed' },
        { model: User, as: 'doctor', attributes: ['id', 'first_name', 'last_name'] },
        { model: User, as: 'dischargeRequestedBy', attributes: ['id', 'first_name', 'last_name'] },
      ],
    });

    // Emit real-time event
    const io = getIo();
    io.emit('admission:created', {
      admission: full,
      timestamp: new Date()
    });

    res.status(201).json({ success: true, data: full });
  } catch (error) { next(error); }
};

exports.getAll = async (req, res, next) => {
  try {
    const where = {};
    if (req.query.status) {
      if (req.query.status === 'awaiting_discharge') {
        where.status = 'admitted';
        where.discharge_requested = true;
      } else if (req.query.status === 'admitted_only') {
        where.status = 'admitted';
        where.discharge_requested = false;
      } else if (req.query.status === 'active_ward') {
        where.status = { [Op.in]: ['admitted', 'pending_transfer'] };
      } else {
        where.status = req.query.status;
      }
    }
    if (req.query.attending_doctor_id) where.attending_doctor_id = req.query.attending_doctor_id;
    if (req.query.assigned_nurse_id) where.assigned_nurse_id = req.query.assigned_nurse_id;
    if (req.query.patient_id) where.patient_id = req.query.patient_id;
    if (req.user && req.user.role === 'nurse' && req.query.all_ward !== 'true' && !req.query.assigned_nurse_id) {
      where.assigned_nurse_id = { [Op.or]: [req.user.id, null] };
    }
    if (req.user && req.user.role === 'doctor' && !req.query.patient_id) {
      where.attending_doctor_id = req.user.id;
    }

    const admissions = await Admission.findAll({
      where,
      include: [
        { model: Patient, as: 'patient' },
        { model: Room, as: 'room' },
        { model: Bed, as: 'bed' },
        { model: User, as: 'doctor', attributes: ['id', 'first_name', 'last_name'] },
        { model: User, as: 'assignedNurse', attributes: ['id', 'first_name', 'last_name', 'staff_position'] },
        { model: User, as: 'admittedBy', attributes: ['id', 'first_name', 'last_name'] },
        { model: User, as: 'dischargeRequestedBy', attributes: ['id', 'first_name', 'last_name'] },
      ],
      order: [['admission_date', 'DESC']],
    });
    res.json({ success: true, data: admissions });
  } catch (error) { next(error); }
};

exports.getById = async (req, res, next) => {
  try {
    const admission = await Admission.findByPk(req.params.id, {
      include: [
        { model: Patient, as: 'patient' },
        { model: Room, as: 'room' },
        { model: Bed, as: 'bed' },
        { model: User, as: 'doctor', attributes: ['id', 'first_name', 'last_name'] },
        { model: User, as: 'assignedNurse', attributes: ['id', 'first_name', 'last_name', 'staff_position'] },
        { model: User, as: 'admittedBy', attributes: ['id', 'first_name', 'last_name'] },
        { model: User, as: 'dischargeRequestedBy', attributes: ['id', 'first_name', 'last_name'] },
        {
          model: RoomTransfer,
          as: 'roomTransfers',
          include: [
            { model: Room, as: 'fromRoom', attributes: ['id', 'room_number'] },
            { model: Bed, as: 'fromBed', attributes: ['id', 'bed_number'] },
            { model: Room, as: 'toRoom', attributes: ['id', 'room_number'] },
            { model: Bed, as: 'toBed', attributes: ['id', 'bed_number'] },
            { model: User, as: 'transferredBy', attributes: ['id', 'first_name', 'last_name'] },
          ],
        },
        {
          model: ExternalTransfer,
          as: 'externalTransfers',
          include: [{ model: User, as: 'approvingDoctor', attributes: ['id', 'first_name', 'last_name'] }],
        },
      ],
    });
    if (!admission) return res.status(404).json({ success: false, message: 'Admission not found.' });
    res.json({ success: true, data: admission });
  } catch (error) { next(error); }
};

exports.requestDischarge = async (req, res, next) => {
  try {
    const admission = await Admission.findByPk(req.params.id, {
      include: [{ model: Patient, as: 'patient' }],
    });
    if (!admission) return res.status(404).json({ success: false, message: 'Admission not found.' });
    if (admission.status === 'discharged') return res.status(400).json({ success: false, message: 'Patient already discharged.' });

    const {
      notes,
      discharge_summary,
      final_diagnosis,
      condition_at_discharge,
      discharge_disposition,
      follow_up_date,
      follow_up_instructions,
      complication,
      surgical_procedure,
      icd_code,
    } = req.body || {};

    await admission.update({
      discharge_requested: true,
      discharge_requested_by: req.user.id,
      discharge_requested_at: new Date(),
      discharge_notes: notes || admission.discharge_notes,
      ...(discharge_summary !== undefined && { discharge_summary }),
      ...(final_diagnosis !== undefined && { final_diagnosis }),
      ...(condition_at_discharge !== undefined && { condition_at_discharge }),
      ...(discharge_disposition !== undefined && { discharge_disposition }),
      ...(follow_up_date !== undefined && { follow_up_date: follow_up_date || null }),
      ...(follow_up_instructions !== undefined && { follow_up_instructions }),
      ...(complication !== undefined && { complication }),
      ...(surgical_procedure !== undefined && { surgical_procedure }),
      ...(icd_code !== undefined && { icd_code }),
      consultation_status: 'completed',
    });

    await notifyInfoDesk({
      type: 'alert',
      title: 'Discharge requested',
      message: `${admission.patient?.first_name || 'A patient'} ${admission.patient?.last_name || ''} is ready for info desk discharge processing.`,
      priority: 'high',
      related_admission_id: admission.id,
    });

    await AuditLog.create({
      user_id: req.user.id,
      action: 'discharge_requested',
      entity_type: 'admission',
      entity_id: admission.id,
      details: { patient_id: admission.patient_id },
      ip_address: req.ip,
    });

    res.json({ success: true, message: 'Discharge request sent to information desk.', data: admission });
  } catch (error) { next(error); }
};

exports.getNursingStaff = async (req, res, next) => {
  try {
    const nurses = await User.findAll({
      where: { role: 'nurse', is_active: true },
      attributes: ['id', 'first_name', 'last_name', 'email', 'staff_position'],
      order: [['first_name', 'ASC'], ['last_name', 'ASC']],
    });
    res.json({ success: true, data: nurses });
  } catch (error) { next(error); }
};

exports.assignNurse = async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ success: false, message: errors.array()[0]?.msg || 'Validation failed.', errors: errors.array() });
  }

  try {
    const admission = await Admission.findByPk(req.params.id, {
      include: [{ model: Patient, as: 'patient', attributes: ['id', 'first_name', 'last_name'] }],
    });
    if (!admission) return res.status(404).json({ success: false, message: 'Admission not found.' });
    if (!['admitted', 'pending_transfer', 'observation'].includes(admission.status)) {
      return res.status(400).json({ success: false, message: 'Cannot assign nurse to a completed or refused admission.' });
    }

    const rawNurseId = req.body.assigned_nurse_id;
    let nurse = null;
    if (rawNurseId) {
      nurse = await User.findOne({ where: { id: rawNurseId, role: 'nurse', is_active: true } });
      if (!nurse) return res.status(404).json({ success: false, message: 'Active nurse account not found.' });
    }

    await admission.update({ assigned_nurse_id: nurse ? nurse.id : null });

    await AuditLog.create({
      user_id: req.user.id,
      action: 'nurse_assigned',
      entity_type: 'admission',
      entity_id: admission.id,
      details: {
        patient_id: admission.patient_id,
        assigned_nurse_id: nurse ? nurse.id : null,
        assigned_nurse_name: nurse ? `${nurse.first_name} ${nurse.last_name}` : null,
      },
      ip_address: req.ip,
    });

    try {
      const io = getIo();
      if (io) {
        io.emit('admission:updated', {
          admission_id: admission.id,
          assigned_nurse_id: nurse ? nurse.id : null,
          timestamp: new Date(),
        });
      }
    } catch (_) {}

    const full = await Admission.findByPk(admission.id, {
      include: [
        { model: Patient, as: 'patient' },
        { model: Room, as: 'room' },
        { model: Bed, as: 'bed' },
        { model: User, as: 'doctor', attributes: ['id', 'first_name', 'last_name'] },
        { model: User, as: 'assignedNurse', attributes: ['id', 'first_name', 'last_name', 'staff_position'] },
      ],
    });

    res.json({
      success: true,
      message: nurse ? `Assigned ${nurse.first_name} ${nurse.last_name} to patient.` : 'Nurse assignment cleared.',
      data: full,
    });
  } catch (error) { next(error); }
};

exports.update = async (req, res, next) => {
  try {
    const admission = await Admission.findByPk(req.params.id);
    if (!admission) return res.status(404).json({ success: false, message: 'Admission not found.' });

    await admission.update(req.body);
    res.json({ success: true, data: admission });
  } catch (error) { next(error); }
};

exports.discharge = async (req, res, next) => {
  try {
    const admission = await Admission.findByPk(req.params.id);
    if (!admission) return res.status(404).json({ success: false, message: 'Admission not found.' });
    if (admission.status === 'discharged') return res.status(400).json({ success: false, message: 'Patient already discharged.' });

    const {
      condition_at_discharge,
      discharge_disposition,
      final_diagnosis,
      discharge_summary,
      follow_up_date,
      follow_up_instructions,
      complication,
      surgical_procedure,
      icd_code,
      discharge_slip_data,
    } = req.body || {};

    const finalDisposition = discharge_disposition || admission.discharge_disposition || 'Discharged';
    const nextStatus = finalDisposition === 'Transferred' ? 'transferred' : 'discharged';

    await admission.update({
      status: nextStatus,
      discharge_requested: false,
      discharge_date: new Date(),
      ...(condition_at_discharge !== undefined && { condition_at_discharge }),
      ...(finalDisposition && { discharge_disposition: finalDisposition }),
      ...(final_diagnosis !== undefined && { final_diagnosis }),
      ...(discharge_summary !== undefined && { discharge_summary }),
      ...(follow_up_date !== undefined && { follow_up_date: follow_up_date || null }),
      ...(follow_up_instructions !== undefined && { follow_up_instructions }),
      ...(complication !== undefined && { complication }),
      ...(surgical_procedure !== undefined && { surgical_procedure }),
      ...(icd_code !== undefined && { icd_code }),
      ...(discharge_slip_data !== undefined && { discharge_slip_data }),
    });

    // Free the bed and sync room occupancy
    if (admission.bed_id) {
      await Bed.update({ is_occupied: false }, { where: { id: admission.bed_id } });
    } else if (admission.room_id) {
      await Room.update({ is_occupied: false }, { where: { id: admission.room_id } });
    }
    await syncRoomOccupancy(admission.room_id);

    // Update patient status to discharged
    await Patient.update({ patient_type: 'discharged' }, { where: { id: admission.patient_id } });

    // Complete active in-hospital prescriptions & skip remaining pending inpatient doses for this admission
    const activeHospitalRx = await Prescription.findAll({
      where: { admission_id: admission.id, type: 'in_hospital', status: 'active' },
      attributes: ['id'],
    });
    if (activeHospitalRx.length > 0) {
      const rxIds = activeHospitalRx.map((r) => r.id);
      await Prescription.update({ status: 'completed' }, { where: { id: { [Op.in]: rxIds } } });
      await PrescriptionItem.update(
        { status: 'completed' },
        { where: { prescription_id: { [Op.in]: rxIds }, status: 'active' } }
      );
    }
    await MedicationSchedule.update(
      { status: 'skipped', notes: 'Skipped on patient discharge' },
      { where: { admission_id: admission.id, status: 'pending' } }
    );

    await AuditLog.create({
      user_id: req.user.id,
      action: 'patient_discharged',
      entity_type: 'admission',
      entity_id: admission.id,
      details: { patient_id: admission.patient_id },
      ip_address: req.ip,
    });

    invalidateRiskCache();
    try {
      const io = getIo();
      if (io) {
        io.emit('admission:discharged', {
          admission_id: admission.id,
          patient_id: admission.patient_id,
          room_id: admission.room_id,
          timestamp: new Date(),
        });
      }
    } catch (_) {}

    res.json({
      success: true,
      message: 'Patient discharged.',
      data: { admission },
    });
  } catch (error) { next(error); }
};

exports.handoverPrescription = async (req, res, next) => {
  try {
    const admission = await Admission.findByPk(req.params.id, {
      include: [{ model: Patient, as: 'patient' }],
    });
    if (!admission) return res.status(404).json({ success: false, message: 'Admission not found.' });

    // Update admission to save diagnosis, notes, and set consultation_status to completed
    await admission.update({
      diagnosis: req.body.diagnosis || admission.diagnosis,
      consultation_notes: req.body.notes || admission.consultation_notes,
      consultation_status: 'completed',
    });

    // Create a pending_encoding prescription
    const prescription = await Prescription.create({
      admission_id: admission.id,
      patient_id: admission.patient_id,
      doctor_id: req.user.id,
      type: 'in_hospital',
      status: 'pending_encoding',
      notes: req.body.notes, // Pass doctor's notes to the prescription draft
    });

    await notifyInfoDesk({
      type: 'alert',
      title: 'Prescription Handover',
      message: `Dr. has handed over a prescription for ${admission.patient?.first_name || 'a patient'} ${admission.patient?.last_name || ''}. Ready for encoding.`,
      priority: 'high',
      related_prescription_id: prescription.id,
      related_admission_id: admission.id,
    });

    await AuditLog.create({
      user_id: req.user.id,
      action: 'prescription_handed_over',
      entity_type: 'admission',
      entity_id: admission.id,
      details: { patient_id: admission.patient_id, prescription_id: prescription.id },
      ip_address: req.ip,
    });

    res.json({ success: true, message: 'Consultation completed and handed over to Info Desk.', data: admission });
  } catch (error) { next(error); }
};

