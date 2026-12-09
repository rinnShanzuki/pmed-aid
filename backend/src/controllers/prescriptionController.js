const { Op } = require('sequelize');
const { Prescription, PrescriptionItem, MedicationSchedule, Patient, User, AuditLog, QrCode, Admission, Room, Bed, Consultation } = require('../models');
const { generateSchedulesForItems } = require('../utils/scheduleGenerator');
const { generateQRDataURL } = require('../utils/qrGenerator');
const { validationResult } = require('express-validator');
const { notifyInfoDesk } = require('../utils/notificationHelper');
const { getIo } = require('../socket');

function buildItemPayloads(items, prescriptionId) {
  return items.map((item) => {
    const num = parseInt(item.duration, 10) || 1;
    const str = (item.duration || '').toLowerCase();
    let days = num;
    if (str.includes('month')) days = num * 30;
    else if (str.includes('week')) days = num * 7;
    else if (str.includes('day')) days = num;

    const startDate = item.start_date ? new Date(item.start_date) : new Date();
    const endDate = item.end_date ? new Date(item.end_date) : new Date(startDate.getTime() + days * 24 * 60 * 60 * 1000);

    return {
      ...item,
      prescription_id: prescriptionId,
      start_date: startDate,
      end_date: endDate,
      status: item.status || 'active',
      start_time: item.start_time === '' ? null : item.start_time,
      interval_hours: item.interval_hours === '' ? null : item.interval_hours,
    };
  });
}

async function createItemsAndSchedules({ items, prescription, patient_id, scheduleAdmissionId }) {
  const createdItems = await PrescriptionItem.bulkCreate(buildItemPayloads(items, prescription.id));
  const scheduleEntries = generateSchedulesForItems(
    createdItems.map((i) => ({
      ...i.toJSON(),
      prescription_id: prescription.id,
      admission_id: scheduleAdmissionId,
      patient_id,
    }))
  );

  if (scheduleEntries.length > 0) {
    const filteredSchedules = scheduleEntries.map((entry) => ({
      ...entry,
      admission_id: entry.admission_id === undefined ? null : entry.admission_id,
    }));
    try {
      await MedicationSchedule.bulkCreate(filteredSchedules);
    } catch (err) {
      if (err.message.includes("Field 'admission_id'") && !scheduleAdmissionId) {
        console.warn('⚠️ Skipping medication schedules for discharge prescription (no admission)');
      } else {
        throw err;
      }
    }
  }
  return { createdItems, scheduleEntries };
}

async function ensureHospitalQrCode({ rxType, effectiveAdmissionId, consultation_id, patient_id, prescription, patient }) {
  if (rxType === 'discharge') return null;

  let qrCode = null;
  if (rxType === 'in_hospital' && effectiveAdmissionId) {
    const existingHospitalQr = await QrCode.findOne({
      where: {
        patient_id,
        type: 'in_hospital',
        status: { [Op.ne]: 'inactive' },
        admission_id: effectiveAdmissionId,
      },
      order: [['created_at', 'DESC']],
    });

    if (existingHospitalQr) {
      await existingHospitalQr.update({
        prescription_id: existingHospitalQr.prescription_id || prescription.id,
        status: 'bound',
        bound_at: existingHospitalQr.bound_at || new Date(),
        bound_user_id: existingHospitalQr.bound_user_id || patient?.user_id || null,
      });
      qrCode = existingHospitalQr;
    }
  }

  if (!qrCode) {
    const isAdmittedHospitalRx = rxType === 'in_hospital' && Boolean(effectiveAdmissionId);
    qrCode = await QrCode.create({
      patient_id,
      admission_id: effectiveAdmissionId,
      consultation_id: consultation_id || null,
      prescription_id: prescription.id,
      type: rxType,
      ...(isAdmittedHospitalRx
        ? {
            status: 'bound',
            bound_at: new Date(),
            bound_user_id: patient?.user_id || null,
          }
        : {}),
    });
  }
  return qrCode;
}

exports.create = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, errors: errors.array() });
    }

    const { admission_id, consultation_id, patient_id, doctor_id, type, notes, items, status } = req.body;
    const prescriptionStatus = status || 'active';
    const rxType = type || 'in_hospital';
    const hasItems = Array.isArray(items) && items.length > 0;
    if (!hasItems && prescriptionStatus !== 'pending_encoding') {
      return res.status(400).json({
        success: false,
        message: 'A prescription must include at least one medication item or be handed over for encoding.',
      });
    }

    if (prescriptionStatus === 'pending_encoding') {
      const prescription = await Prescription.create({
        admission_id: admission_id || null,
        consultation_id: consultation_id || null,
        patient_id,
        doctor_id: req.user.role === 'doctor' ? req.user.id : (doctor_id || req.user.id),
        type: rxType,
        status: prescriptionStatus,
        notes,
        prescribed_time: new Date().toTimeString().slice(0, 8),
      });
      return res.status(201).json({
        success: true,
        data: prescription,
        meta: { schedules_generated: 0 },
      });
    }

    let effectiveAdmissionId = admission_id || null;
    if (!effectiveAdmissionId && rxType === 'in_hospital') {
      const activeAdm = await Admission.findOne({
        where: { patient_id, status: { [Op.in]: ['admitted', 'pending_transfer'] } },
        attributes: ['id'],
        order: [['admission_date', 'DESC']],
      });
      if (activeAdm) effectiveAdmissionId = activeAdm.id;
    }

    // Merge into existing active, undispensed prescription within the same consultation + type
    let prescription = null;
    let isMerged = false;
    if (consultation_id && prescriptionStatus === 'active') {
      prescription = await Prescription.findOne({
        where: {
          patient_id,
          consultation_id,
          type: rxType,
          status: 'active',
          dispensed: false,
        },
        order: [['created_at', 'DESC']],
      });
      if (prescription) {
        isMerged = true;
        const nextNotes = notes && notes.trim()
          ? (prescription.notes && !prescription.notes.includes(notes.trim())
            ? `${prescription.notes}\n${notes.trim()}`
            : (prescription.notes || notes.trim()))
          : prescription.notes;
        await prescription.update({
          admission_id: prescription.admission_id || effectiveAdmissionId,
          notes: nextNotes,
        });
      }
    }

    if (!prescription) {
      prescription = await Prescription.create({
        admission_id: effectiveAdmissionId,
        consultation_id: consultation_id || null,
        patient_id,
        doctor_id: req.user.role === 'doctor' ? req.user.id : (doctor_id || req.user.id),
        type: rxType,
        status: prescriptionStatus,
        notes,
        prescribed_time: new Date().toTimeString().slice(0, 8),
      });
    }

    const scheduleAdmissionId = rxType === 'discharge' ? null : (effectiveAdmissionId || prescription.admission_id || null);
    const { scheduleEntries } = await createItemsAndSchedules({
      items,
      prescription,
      patient_id,
      scheduleAdmissionId,
    });

    const patient = await Patient.findByPk(patient_id, { attributes: ['first_name', 'last_name', 'user_id'] });
    await notifyInfoDesk({
      type: 'alert',
      title: isMerged
        ? 'Prescription items added'
        : (rxType === 'discharge' ? 'Take-home prescription ready' : 'Prescription ready for QR processing'),
      message: `${patient ? `${patient.first_name} ${patient.last_name}` : 'A patient'} has ${isMerged ? 'updated' : 'a'} ${rxType === 'discharge' ? 'take-home prescription ready for review.' : 'in-hospital prescription ready for review and QR generation.'}`,
      priority: rxType === 'discharge' ? 'high' : 'medium',
      related_prescription_id: prescription.id,
      related_admission_id: effectiveAdmissionId,
    });

    await AuditLog.create({
      user_id: req.user.id,
      action: isMerged ? 'prescription_items_merged' : 'prescription_created',
      entity_type: 'prescription',
      entity_id: prescription.id,
      details: { type: rxType, items_count: items.length, schedules_generated: scheduleEntries.length, merged: isMerged },
      ip_address: req.ip,
    });

    const full = await Prescription.findByPk(prescription.id, {
      include: [
        { model: PrescriptionItem, as: 'items' },
        { model: User, as: 'doctor', attributes: ['id', 'first_name', 'last_name'] },
        { model: Patient, as: 'patient', attributes: ['id', 'first_name', 'last_name'] },
        { model: Consultation, as: 'consultation', attributes: ['id', 'consultation_type', 'status', 'created_at'] },
      ],
    });

    const qrCode = await ensureHospitalQrCode({
      rxType,
      effectiveAdmissionId: effectiveAdmissionId || prescription.admission_id,
      consultation_id,
      patient_id,
      prescription,
      patient,
    });
    const qrImage = qrCode ? await generateQRDataURL(qrCode.code) : null;

    const io = getIo();
    io.emit(isMerged ? 'prescription:updated' : 'prescription:created', {
      prescription: full,
      qr_code: qrCode?.code || null,
      timestamp: new Date(),
    });

    res.status(201).json({
      success: true,
      data: full,
      merged_into_prescription_id: isMerged ? prescription.id : null,
      qr_code: qrCode?.code || null,
      qr_image: qrImage,
      meta: { schedules_generated: scheduleEntries.length },
    });
  } catch (error) { next(error); }
};

exports.getAll = async (req, res, next) => {
  try {
    const where = {};
    if (req.query.patient_id) where.patient_id = req.query.patient_id;
    if (req.query.admission_id) where.admission_id = req.query.admission_id;
    if (req.query.consultation_id) where.consultation_id = req.query.consultation_id;
    if (req.query.status) where.status = req.query.status;
    if (req.query.type) where.type = req.query.type;

    if (req.user.role === 'patient') {
      const patient = await Patient.findOne({ where: { user_id: req.user.id } });
      if (!patient) return res.json({ success: true, data: [] });
      where.patient_id = patient.id;
    } else if (req.user.role === 'doctor' && !req.query.patient_id && !req.query.admission_id && !req.query.consultation_id) {
      where.doctor_id = req.user.id;
    }

    const prescriptions = await Prescription.findAll({
      where,
      include: [
        { model: PrescriptionItem, as: 'items' },
        { model: User, as: 'doctor', attributes: ['id', 'first_name', 'last_name'] },
        { model: Patient, as: 'patient', attributes: ['id', 'first_name', 'last_name', 'patient_type'] },
        { model: Consultation, as: 'consultation', attributes: ['id', 'consultation_type', 'status', 'created_at'] },
        {
          model: Admission,
          as: 'admission',
          attributes: ['id', 'status', 'room_id', 'bed_id', 'admission_date', 'discharge_date'],
          include: [
            { model: Room, as: 'room', attributes: ['id', 'room_number', 'room_type'] },
            { model: Bed, as: 'bed', attributes: ['id', 'bed_number'] },
          ],
        },
      ],
      order: [['created_at', 'DESC']],
    });
    res.json({ success: true, data: prescriptions });
  } catch (error) { next(error); }
};

exports.getById = async (req, res, next) => {
  try {
    const prescription = await Prescription.findByPk(req.params.id, {
      include: [
        { model: PrescriptionItem, as: 'items' },
        { model: User, as: 'doctor', attributes: ['id', 'first_name', 'last_name'] },
        { model: Patient, as: 'patient' },
        { model: Consultation, as: 'consultation', attributes: ['id', 'consultation_type', 'status', 'created_at'] },
        {
          model: Admission,
          as: 'admission',
          include: [
            { model: Room, as: 'room', attributes: ['id', 'room_number', 'room_type'] },
            { model: Bed, as: 'bed', attributes: ['id', 'bed_number'] },
          ],
        },
      ],
    });
    if (!prescription) return res.status(404).json({ success: false, message: 'Prescription not found.' });
    if (req.user.role === 'patient') {
      const patient = await Patient.findOne({ where: { user_id: req.user.id } });
      if (!patient || patient.id !== prescription.patient_id) {
        return res.status(403).json({ success: false, message: 'Access denied.' });
      }
    }
    res.json({ success: true, data: prescription });
  } catch (error) { next(error); }
};

exports.update = async (req, res, next) => {
  try {
    const prescription = await Prescription.findByPk(req.params.id);
    if (!prescription) return res.status(404).json({ success: false, message: 'Prescription not found.' });
    if (req.user.role === 'doctor' && prescription.doctor_id !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }
    const updates = { ...req.body };
    if (req.user.role === 'doctor') {
      delete updates.patient_id;
      delete updates.doctor_id;
    }
    await prescription.update(updates);
    res.json({ success: true, data: prescription });
  } catch (error) { next(error); }
};

exports.addItems = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, message: errors.array()[0]?.msg || 'Validation failed.', errors: errors.array() });
    }

    const { items, notes } = req.body;
    if (!items?.length) return res.status(400).json({ success: false, message: 'Items array required.' });

    const prescription = await Prescription.findByPk(req.params.id);
    if (!prescription) return res.status(404).json({ success: false, message: 'Prescription not found.' });
    if (req.user.role === 'doctor' && prescription.doctor_id !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }

    if (notes) await prescription.update({ notes });

    const createdItems = await PrescriptionItem.bulkCreate(
      items.map(i => {
        let num = parseInt(i.duration, 10) || 1;
        let str = (i.duration || '').toLowerCase();
        let days = num;
        if (str.includes('month')) days = num * 30;
        else if (str.includes('week')) days = num * 7;
        else if (str.includes('day')) days = num;

        const startDate = i.start_date ? new Date(i.start_date) : new Date();
        const endDate = i.end_date ? new Date(i.end_date) : new Date(startDate.getTime() + days * 24 * 60 * 60 * 1000);

        return {
          ...i,
          prescription_id: prescription.id,
          start_date: startDate,
          end_date: endDate,
          status: i.status || 'active'
        };
      })
    );

    const scheduleAdmissionId = prescription.type === 'discharge' ? null : prescription.admission_id;
    const scheduleEntries = generateSchedulesForItems(
      createdItems.map(i => ({
        ...i.toJSON(),
        prescription_id: prescription.id,
        admission_id: scheduleAdmissionId,
        patient_id: prescription.patient_id,
      }))
    );
    if (scheduleEntries.length > 0) await MedicationSchedule.bulkCreate(scheduleEntries);

    let qrCodeCode = null;
    if (prescription.status === 'pending_encoding') {
      await prescription.update({ status: 'active' });
      // Generate QR only for in-hospital prescriptions (take-home/discharge prescriptions use Home Medication Sheet without QR)
      if (prescription.type !== 'discharge') {
        const qrCode = await QrCode.create({
          patient_id: prescription.patient_id,
          admission_id: prescription.admission_id,
          prescription_id: prescription.id,
          type: prescription.type || 'in_hospital',
        });
        qrCodeCode = qrCode.code;
      }
    }

    const patient = await Patient.findByPk(prescription.patient_id, { attributes: ['first_name', 'last_name'] });
    await notifyInfoDesk({
      type: 'alert',
      title: 'Prescription updated',
      message: `${patient ? `${patient.first_name} ${patient.last_name}` : 'A patient'} has newly added prescription items ready for review.`,
      priority: 'medium',
      related_prescription_id: prescription.id,
      related_admission_id: prescription.admission_id,
    });

    let qrImage = null;
    if (qrCodeCode) {
      qrImage = await generateQRDataURL(qrCodeCode);
    }

    const full = await Prescription.findByPk(prescription.id, {
      include: [{ model: PrescriptionItem, as: 'items' }],
    });
    res.status(201).json({ success: true, data: full, qr_code: qrCodeCode, qr_image: qrImage, meta: { schedules_generated: scheduleEntries.length } });
  } catch (error) { next(error); }
};

exports.updateItem = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, message: errors.array()[0]?.msg || 'Validation failed.', errors: errors.array() });
    }

    const item = await PrescriptionItem.findByPk(req.params.id, {
      include: [{ model: Prescription, as: 'prescription', attributes: ['id', 'doctor_id'] }],
    });
    if (!item) return res.status(404).json({ success: false, message: 'Item not found.' });
    if (req.user.role === 'doctor' && item.prescription?.doctor_id !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }
    const updates = { ...req.body };
    delete updates.prescription_id;
    await item.update(updates);
    res.json({ success: true, data: item });
  } catch (error) { next(error); }
};
