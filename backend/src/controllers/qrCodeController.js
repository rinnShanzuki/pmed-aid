const { QrCode, MedicationSchedule, Patient, PrescriptionItem, User, Prescription, Admission, Room, Bed } = require('../models');
const { generateQRDataURL } = require('../utils/qrGenerator');
const { validationResult } = require('express-validator');
const { Op } = require('sequelize');
const { getManilaDayBounds } = require('../utils/timezone');
const { parseNurseRoles } = require('../middlewares/chargeNurseGuard');

exports.generate = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ success: false, errors: errors.array() });

    const { patient_id, admission_id, prescription_id, type } = req.body;

    const qrCode = await QrCode.create({ patient_id, admission_id, prescription_id: prescription_id || null, type });
    const qr_image = await generateQRDataURL(qrCode.code);

    res.status(201).json({ success: true, data: { ...qrCode.toJSON(), qr_image } });
  } catch (error) { next(error); }
};

exports.scan = async (req, res, next) => {
  try {
    if (req.user?.role === 'nurse' && !parseNurseRoles(req.user.staff_position).includes('Medication Nurse')) {
      return res.status(403).json({
        success: false,
        message: 'QR scanning is only open when Medication Nurse is selected for your active shift.',
      });
    }

    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ success: false, errors: errors.array() });

    let { code } = req.body;
    if (code && typeof code === 'string') {
      code = code.trim();
      if (code.includes('code=')) {
        try {
          const parsed = new URL(code, 'http://dummy.local');
          code = parsed.searchParams.get('code') || code;
        } catch (_) {}
      }
    }

    const qrCode = await QrCode.findOne({
      where: { code },
      include: [
        { model: Patient, as: 'patient' },
        {
          model: Admission,
          as: 'admission',
          include: [
            { model: Room, as: 'room', attributes: ['id', 'room_number', 'room_type'] },
            { model: Bed, as: 'bed', attributes: ['id', 'bed_number'] },
          ],
        },
        {
          model: Prescription,
          as: 'prescription',
          attributes: ['id', 'admission_id', 'type', 'status'],
          include: [{
            model: Admission,
            as: 'admission',
            include: [
              { model: Room, as: 'room', attributes: ['id', 'room_number', 'room_type'] },
              { model: Bed, as: 'bed', attributes: ['id', 'bed_number'] },
            ],
          }],
        },
      ],
    });
    if (!qrCode) return res.status(404).json({ success: false, message: 'QR code not found.' });
    if (qrCode.status === 'inactive') return res.status(400).json({ success: false, message: 'QR code is no longer active.' });

    // Get today's pending/upcoming schedules
    const now = new Date();
    const updateData = { last_scan_date: now };
    if (!qrCode.first_scan_date) updateData.first_scan_date = now;

    await qrCode.update(updateData);

    const { start: today, end: tomorrow } = getManilaDayBounds(now, 0);

    const where = {
      patient_id: qrCode.patient_id,
      scheduled_time: { [Op.gte]: today, [Op.lt]: tomorrow },
    };
    if (qrCode.prescription_id) where.prescription_id = qrCode.prescription_id;

    const schedules = await MedicationSchedule.findAll({
      where,
      include: [{ model: PrescriptionItem, as: 'prescriptionItem' }],
      order: [['scheduled_time', 'ASC']],
    });

    const resolvedAdmission = qrCode.admission
      || qrCode.prescription?.admission
      || await Admission.findOne({
        where: { patient_id: qrCode.patient_id, status: { [Op.in]: ['admitted', 'pending_transfer'] } },
        include: [
          { model: Room, as: 'room', attributes: ['id', 'room_number', 'room_type'] },
          { model: Bed, as: 'bed', attributes: ['id', 'bed_number'] },
        ],
        order: [['admission_date', 'DESC']],
      });

    res.json({ success: true, data: { patient: qrCode.patient, qr_code: qrCode, admission: resolvedAdmission, schedules } });
  } catch (error) { next(error); }
};

exports.verify = async (req, res, next) => {
  try {
    let { code } = req.body;
    if (code && typeof code === 'string') {
      code = code.trim();
      if (code.includes('code=')) {
        try {
          const parsed = new URL(code, 'http://dummy.local');
          code = parsed.searchParams.get('code') || code;
        } catch (_) {}
      }
    }
    const qrCode = await QrCode.findOne({
      where: { code },
      include: [{ model: Patient, as: 'patient', attributes: ['first_name', 'last_name'] }],
    });
    if (!qrCode) return res.status(404).json({ success: false, message: 'QR code not found.' });

    res.json({
      success: true,
      data: {
        code: qrCode.code,
        type: qrCode.type,
        patient_id: qrCode.patient_id,
        admission_id: qrCode.admission_id,
        is_bound: Boolean(qrCode.bound_user_id),
        is_active: qrCode.status !== 'inactive',
        patient_name: `${qrCode.patient?.first_name || ''} ${qrCode.patient?.last_name || ''}`.trim(),
        patient: {
          first_name: qrCode.patient?.first_name || '',
          last_name: qrCode.patient?.last_name || '',
        },
      },
    });
  } catch (error) { next(error); }
};

exports.getByPatient = async (req, res, next) => {
  try {
    if (req.user.role === 'patient') {
      const patient = await Patient.findOne({ where: { user_id: req.user.id } });
      if (!patient || String(patient.id) !== String(req.params.patientId)) {
        return res.status(403).json({ success: false, message: 'Access denied.' });
      }
    }

    const qrCodes = await QrCode.findAll({
      where: { patient_id: req.params.patientId },
      include: [
        { model: User, as: 'boundUser', attributes: ['id', 'email'] },
        {
          model: Admission,
          as: 'admission',
          include: [
            { model: Room, as: 'room', attributes: ['id', 'room_number', 'room_type'] },
            { model: Bed, as: 'bed', attributes: ['id', 'bed_number'] },
          ],
        },
        {
          model: Prescription,
          as: 'prescription',
          attributes: ['id', 'admission_id', 'type', 'status'],
          include: [{
            model: Admission,
            as: 'admission',
            include: [
              { model: Room, as: 'room', attributes: ['id', 'room_number', 'room_type'] },
              { model: Bed, as: 'bed', attributes: ['id', 'bed_number'] },
            ],
          }],
        },
      ],
      order: [['created_at', 'DESC']],
    });

    const codesWithImages = await Promise.all(
      qrCodes.map(async qr => ({
        ...qr.toJSON(),
        qr_image: await generateQRDataURL(qr.code),
      }))
    );

    res.json({ success: true, data: codesWithImages });
  } catch (error) { next(error); }
};
