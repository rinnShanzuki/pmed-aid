const {
  Admission, Patient, Room, Bed, RoomTransfer, ExternalTransfer,
  User, Consultation, Prescription, PrescriptionItem, AuditLog, sequelize
} = require('../models');
const { Op } = require('sequelize');
const { validationResult } = require('express-validator');
const { syncRoomOccupancy } = require('../utils/roomSync');
const { notifyInfoDesk } = require('../utils/notificationHelper');
const { getIo } = require('../socket');
const { invalidateRiskCache } = require('../ml/riskScorer');

/**
 * Internal room/bed transfer (direct execution by Ward Nurse, Charge Nurse, or Doctor).
 * Moves patient from current room/bed to destination room/bed, updates bed occupancy,
 * and records full transfer history.
 */
exports.transferRoom = async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ success: false, message: errors.array()[0]?.msg || 'Validation failed.', errors: errors.array() });
  }

  const transaction = await sequelize.transaction();
  try {
    const admission = await Admission.findByPk(req.params.id, {
      include: [{ model: Patient, as: 'patient', attributes: ['id', 'first_name', 'last_name'] }],
      transaction,
    });
    if (!admission) {
      await transaction.rollback();
      return res.status(404).json({ success: false, message: 'Admission not found.' });
    }
    if (!['admitted', 'pending_transfer'].includes(admission.status)) {
      await transaction.rollback();
      return res.status(400).json({ success: false, message: 'Only active inpatient admissions can be transferred between rooms.' });
    }

    const { to_room_id, to_bed_id, reason, notes, ordered_by } = req.body;
    const toRoom = await Room.findByPk(to_room_id, { transaction });
    if (!toRoom || !toRoom.is_active) {
      await transaction.rollback();
      return res.status(404).json({ success: false, message: 'Target room not found or inactive.' });
    }

    let resolvedToBed = null;
    if (!toRoom.is_flexible) {
      const roomBeds = await Bed.findAll({ where: { room_id: toRoom.id, is_active: true }, transaction });
      if (to_bed_id) {
        resolvedToBed = roomBeds.find((b) => String(b.id) === String(to_bed_id));
        if (!resolvedToBed) {
          await transaction.rollback();
          return res.status(404).json({ success: false, message: 'Target bed not found in selected room.' });
        }
        if (resolvedToBed.is_occupied && String(resolvedToBed.id) !== String(admission.bed_id)) {
          await transaction.rollback();
          return res.status(409).json({ success: false, message: 'Target bed is already occupied.' });
        }
      } else if (roomBeds.length > 0) {
        resolvedToBed = roomBeds.find((b) => !b.is_occupied) || null;
        if (!resolvedToBed) {
          await transaction.rollback();
          return res.status(409).json({ success: false, message: 'No available beds left in the target room.' });
        }
      } else if (toRoom.is_occupied && String(toRoom.id) !== String(admission.room_id)) {
        await transaction.rollback();
        return res.status(409).json({ success: false, message: 'Target room is currently full.' });
      }
    }

    const fromRoomId = admission.room_id;
    const fromBedId = admission.bed_id;

    // Free previous bed
    if (fromBedId) {
      await Bed.update({ is_occupied: false }, { where: { id: fromBedId }, transaction });
    } else if (fromRoomId && String(fromRoomId) !== String(toRoom.id)) {
      const prevRoom = await Room.findByPk(fromRoomId, { transaction });
      if (prevRoom && !prevRoom.is_flexible) {
        await prevRoom.update({ is_occupied: false }, { transaction });
      }
    }

    // Occupy new bed
    if (resolvedToBed) {
      await resolvedToBed.update({ is_occupied: true }, { transaction });
    } else if (!toRoom.is_flexible) {
      await toRoom.update({ is_occupied: true }, { transaction });
    }

    await syncRoomOccupancy(fromRoomId, transaction);
    await syncRoomOccupancy(toRoom.id, transaction);

    await admission.update({
      room_id: toRoom.id,
      bed_id: resolvedToBed ? resolvedToBed.id : null,
    }, { transaction });

    const transfer = await RoomTransfer.create({
      admission_id: admission.id,
      patient_id: admission.patient_id,
      from_room_id: fromRoomId || null,
      from_bed_id: fromBedId || null,
      to_room_id: toRoom.id,
      to_bed_id: resolvedToBed ? resolvedToBed.id : null,
      reason: String(reason).trim(),
      notes: notes || null,
      transferred_by: req.user.id,
      ordered_by: ordered_by || null,
      transferred_at: new Date(),
    }, { transaction });

    await AuditLog.create({
      user_id: req.user.id,
      action: 'room_transferred',
      entity_type: 'admission',
      entity_id: admission.id,
      details: {
        patient_id: admission.patient_id,
        from_room_id: fromRoomId,
        from_bed_id: fromBedId,
        to_room_id: toRoom.id,
        to_bed_id: resolvedToBed ? resolvedToBed.id : null,
        reason,
      },
      ip_address: req.ip,
    }, { transaction });

    await transaction.commit();

    const pName = admission.patient ? `${admission.patient.first_name} ${admission.patient.last_name}` : 'Patient';
    const destLabel = resolvedToBed ? `${toRoom.room_number} (${resolvedToBed.bed_number})` : toRoom.room_number;
    await notifyInfoDesk({
      type: 'alert',
      title: 'Patient Room Transferred',
      message: `${pName} has been transferred to ${destLabel}. Reason: ${reason}`,
      priority: 'medium',
      related_admission_id: admission.id,
    });

    try {
      const io = getIo();
      if (io) {
        io.emit('admission:room_transferred', {
          admission_id: admission.id,
          patient_id: admission.patient_id,
          to_room_id: toRoom.id,
          to_bed_id: resolvedToBed ? resolvedToBed.id : null,
          timestamp: new Date(),
        });
      }
    } catch (_) {}

    const fullTransfer = await RoomTransfer.findByPk(transfer.id, {
      include: [
        { model: Room, as: 'fromRoom', attributes: ['id', 'room_number', 'room_type'] },
        { model: Bed, as: 'fromBed', attributes: ['id', 'bed_number'] },
        { model: Room, as: 'toRoom', attributes: ['id', 'room_number', 'room_type'] },
        { model: Bed, as: 'toBed', attributes: ['id', 'bed_number'] },
        { model: User, as: 'transferredBy', attributes: ['id', 'first_name', 'last_name', 'role'] },
        { model: User, as: 'orderedBy', attributes: ['id', 'first_name', 'last_name', 'role'] },
      ],
    });

    res.status(201).json({ success: true, message: 'Patient transferred to new room/bed.', data: fullTransfer });
  } catch (error) {
    if (!transaction.finished) await transaction.rollback();
    next(error);
  }
};

exports.getRoomTransfers = async (req, res, next) => {
  try {
    const where = {};
    if (req.params.id) where.admission_id = req.params.id;
    if (req.query.admission_id) where.admission_id = req.query.admission_id;
    if (req.query.patient_id) where.patient_id = req.query.patient_id;

    const transfers = await RoomTransfer.findAll({
      where,
      include: [
        { model: Patient, as: 'patient', attributes: ['id', 'first_name', 'last_name'] },
        { model: Room, as: 'fromRoom', attributes: ['id', 'room_number', 'room_type'] },
        { model: Bed, as: 'fromBed', attributes: ['id', 'bed_number'] },
        { model: Room, as: 'toRoom', attributes: ['id', 'room_number', 'room_type'] },
        { model: Bed, as: 'toBed', attributes: ['id', 'bed_number'] },
        { model: User, as: 'transferredBy', attributes: ['id', 'first_name', 'last_name', 'role'] },
        { model: User, as: 'orderedBy', attributes: ['id', 'first_name', 'last_name', 'role'] },
      ],
      order: [['transferred_at', 'DESC']],
    });
    res.json({ success: true, data: transfers });
  } catch (error) { next(error); }
};

/**
 * Stage 1 of External Transfer (e.g. Transfer to Calapan / Hospital of Choice):
 * Marks admission 'pending_transfer' while patient stays at RUR Hospital continuing active care
 * until the receiving hospital confirms bed availability ("go signal").
 */
exports.requestExternalTransfer = async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ success: false, message: errors.array()[0]?.msg || 'Validation failed.', errors: errors.array() });
  }

  try {
    const admission = await Admission.findByPk(req.params.id, {
      include: [
        { model: Patient, as: 'patient' },
        {
          model: Prescription,
          as: 'prescriptions',
          include: [{ model: PrescriptionItem, as: 'items' }],
        },
        { model: Consultation, as: 'consultations', order: [['created_at', 'DESC']] },
      ],
    });
    if (!admission) return res.status(404).json({ success: false, message: 'Admission not found.' });
    if (!['admitted', 'observation'].includes(admission.status)) {
      return res.status(400).json({ success: false, message: 'Only active admissions can be queued for external transfer.' });
    }

    const {
      destination_hospital,
      referral_reason,
      approving_doctor_id,
      clinical_summary,
      medications_endorsed,
      lab_results_attached,
      vital_signs_at_transfer,
      endorsement_notes,
    } = req.body;

    // Auto-compile medications endorsed if caller didn't send custom text
    let resolvedMeds = medications_endorsed;
    if (!resolvedMeds && admission.prescriptions?.length) {
      const lines = [];
      for (const rx of admission.prescriptions) {
        for (const it of rx.items || []) {
          lines.push(`${it.medication_name} ${it.dosage} (${it.route}, ${it.frequency}x/${it.frequency_unit})`);
        }
      }
      resolvedMeds = lines.join('; ') || null;
    }

    const resolvedClinical = clinical_summary || [
      admission.diagnosis && `Diagnosis: ${admission.diagnosis}`,
      admission.treatment_plan && `Plan: ${admission.treatment_plan}`,
      admission.progress_notes && `Progress: ${admission.progress_notes}`,
    ].filter(Boolean).join('\n') || null;

    const transfer = await ExternalTransfer.create({
      admission_id: admission.id,
      patient_id: admission.patient_id,
      destination_hospital: String(destination_hospital).trim(),
      referral_reason: String(referral_reason).trim(),
      status: 'pending_confirmation',
      approving_doctor_id: approving_doctor_id || admission.attending_doctor_id || req.user.id,
      prepared_by: req.user.id,
      clinical_summary: resolvedClinical,
      medications_endorsed: resolvedMeds,
      lab_results_attached: lab_results_attached || null,
      vital_signs_at_transfer: vital_signs_at_transfer || admission.consultations?.[0]?.vital_signs || null,
      endorsement_notes: endorsement_notes || null,
      requested_at: new Date(),
    });

    await admission.update({
      status: 'pending_transfer',
      transfer_destination: String(destination_hospital).trim(),
      transfer_reason: String(referral_reason).trim(),
      transfer_requested_at: new Date(),
    });

    await AuditLog.create({
      user_id: req.user.id,
      action: 'external_transfer_requested',
      entity_type: 'admission',
      entity_id: admission.id,
      details: {
        external_transfer_id: transfer.id,
        destination_hospital,
        referral_reason,
      },
      ip_address: req.ip,
    });

    const pName = admission.patient ? `${admission.patient.first_name} ${admission.patient.last_name}` : 'Patient';
    await notifyInfoDesk({
      type: 'alert',
      title: 'External Transfer Initiated',
      message: `${pName} is awaiting receiving hospital confirmation for transfer to ${destination_hospital}.`,
      priority: 'high',
      related_admission_id: admission.id,
    });

    try {
      const io = getIo();
      if (io) io.emit('admission:external_transfer_requested', { admission_id: admission.id, transfer_id: transfer.id, timestamp: new Date() });
    } catch (_) {}

    res.status(201).json({ success: true, message: 'External referral logged. Patient remains active until destination confirms.', data: transfer });
  } catch (error) { next(error); }
};

/**
 * Stage 2 of External Transfer: Receiving hospital gave go signal and patient physically departs.
 * Frees bed/room, marks admission 'transferred', and removes patient from active ward census.
 */
exports.confirmExternalTransfer = async (req, res, next) => {
  const transaction = await sequelize.transaction();
  try {
    const transfer = await ExternalTransfer.findByPk(req.params.transferId, { transaction });
    if (!transfer) {
      await transaction.rollback();
      return res.status(404).json({ success: false, message: 'External transfer record not found.' });
    }
    if (transfer.status !== 'pending_confirmation') {
      await transaction.rollback();
      return res.status(400).json({ success: false, message: `Transfer is already ${transfer.status}.` });
    }

    const admission = await Admission.findByPk(transfer.admission_id, {
      include: [{ model: Patient, as: 'patient', attributes: ['id', 'first_name', 'last_name'] }],
      transaction,
    });
    if (!admission) {
      await transaction.rollback();
      return res.status(404).json({ success: false, message: 'Associated admission not found.' });
    }

    const now = new Date();
    await transfer.update({
      status: 'transferred',
      confirmed_by: req.user.id,
      confirmed_at: now,
      transferred_at: now,
      endorsement_notes: req.body.endorsement_notes || transfer.endorsement_notes,
      vital_signs_at_transfer: req.body.vital_signs_at_transfer || transfer.vital_signs_at_transfer,
    }, { transaction });

    await admission.update({
      status: 'transferred',
      discharge_requested: false,
      transferred_at: now,
      discharge_date: now,
    }, { transaction });

    if (admission.bed_id) {
      await Bed.update({ is_occupied: false }, { where: { id: admission.bed_id }, transaction });
    } else if (admission.room_id) {
      await Room.update({ is_occupied: false }, { where: { id: admission.room_id }, transaction });
    }
    await syncRoomOccupancy(admission.room_id, transaction);

    await Patient.update({ patient_type: 'discharged' }, { where: { id: admission.patient_id }, transaction });

    await AuditLog.create({
      user_id: req.user.id,
      action: 'external_transfer_completed',
      entity_type: 'admission',
      entity_id: admission.id,
      details: {
        external_transfer_id: transfer.id,
        destination_hospital: transfer.destination_hospital,
      },
      ip_address: req.ip,
    }, { transaction });

    await transaction.commit();
    invalidateRiskCache();

    const pName = admission.patient ? `${admission.patient.first_name} ${admission.patient.last_name}` : 'Patient';
    await notifyInfoDesk({
      type: 'alert',
      title: 'Patient Transferred Out',
      message: `${pName} has been transferred to ${transfer.destination_hospital}. Bed is now available.`,
      priority: 'medium',
      related_admission_id: admission.id,
    });

    try {
      const io = getIo();
      if (io) io.emit('admission:external_transferred', { admission_id: admission.id, transfer_id: transfer.id, timestamp: now });
    } catch (_) {}

    res.json({ success: true, message: 'External transfer finalized and bed freed.', data: transfer });
  } catch (error) {
    if (!transaction.finished) await transaction.rollback();
    next(error);
  }
};

exports.cancelExternalTransfer = async (req, res, next) => {
  try {
    const transfer = await ExternalTransfer.findByPk(req.params.transferId);
    if (!transfer) return res.status(404).json({ success: false, message: 'External transfer record not found.' });
    if (transfer.status !== 'pending_confirmation') {
      return res.status(400).json({ success: false, message: 'Only pending transfers can be cancelled.' });
    }

    await transfer.update({ status: 'cancelled' });
    await Admission.update(
      { status: 'admitted' },
      { where: { id: transfer.admission_id, status: 'pending_transfer' } }
    );

    res.json({ success: true, message: 'Pending external transfer cancelled.', data: transfer });
  } catch (error) { next(error); }
};

exports.getExternalTransfers = async (req, res, next) => {
  try {
    const where = {};
    if (req.params.id) where.admission_id = req.params.id;
    if (req.query.admission_id) where.admission_id = req.query.admission_id;
    if (req.query.patient_id) where.patient_id = req.query.patient_id;
    if (req.query.status) where.status = req.query.status;

    const transfers = await ExternalTransfer.findAll({
      where,
      include: [
        { model: Patient, as: 'patient', attributes: ['id', 'first_name', 'last_name', 'age', 'gender'] },
        { model: Admission, as: 'admission', attributes: ['id', 'room_id', 'bed_id', 'status', 'diagnosis'] },
        { model: User, as: 'approvingDoctor', attributes: ['id', 'first_name', 'last_name'] },
        { model: User, as: 'preparedBy', attributes: ['id', 'first_name', 'last_name'] },
        { model: User, as: 'confirmedBy', attributes: ['id', 'first_name', 'last_name'] },
      ],
      order: [['requested_at', 'DESC']],
    });
    res.json({ success: true, data: transfers });
  } catch (error) { next(error); }
};
