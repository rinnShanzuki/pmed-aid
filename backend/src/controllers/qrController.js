const { QrCode, Patient, Admission, User, Prescription, AuditLog } = require('../models');
const { generateQRDataURL } = require('../utils/qrGenerator');

exports.getAll = async (req, res, next) => {
  try {
    const where = {};
    if (req.query.patient_id) where.patient_id = req.query.patient_id;
    if (req.query.admission_id) where.admission_id = req.query.admission_id;
    if (req.query.status === 'active') where.is_active = true;
    if (req.query.status === 'inactive') where.is_active = false;
    if (req.query.type) where.type = req.query.type;

    const qrCodes = await QrCode.findAll({
      where,
      include: [
        { model: Patient, as: 'patient' },
        { model: Admission, as: 'admission' },
        { model: Prescription, as: 'prescription', attributes: ['id', 'type', 'status'] },
        { model: User, as: 'boundUser', attributes: ['id', 'email', 'first_name', 'last_name'] }
      ],
      order: [['created_at', 'DESC']]
    });

    const data = await Promise.all(qrCodes.map(async qr => {
      const json = qr.toJSON();
      return {
        ...json,
        status: json.status || (json.bound_user_id ? 'bound' : 'active'),
        qr_image: await generateQRDataURL(json.code),
      };
    }));

    res.json({ success: true, data });
  } catch (error) { next(error); }
};

exports.generate = async (req, res, next) => {
  try {
    const { patient_id, admission_id, type } = req.body;

    // Invalidate existing active QR codes for this admission
    if (admission_id) {
      await QrCode.update(
        { is_active: false },
        { where: { admission_id, is_active: true } }
      );
    }

    const qrCode = await QrCode.create({
      patient_id,
      admission_id,
      prescription_id: req.body.prescription_id || null,
      type: type || 'discharge',
    });

    const fullQr = await QrCode.findByPk(qrCode.id, {
      include: [
        { model: Patient, as: 'patient' },
        { model: Admission, as: 'admission' }
      ]
    });

    res.status(201).json({ success: true, data: { ...fullQr.toJSON(), qr_image: await generateQRDataURL(fullQr.code) } });
  } catch (error) { next(error); }
};

exports.getById = async (req, res, next) => {
  try {
    const qrCode = await QrCode.findByPk(req.params.id, {
      include: [
        { model: Patient, as: 'patient' },
        { model: Admission, as: 'admission' },
        { model: User, as: 'boundUser', attributes: ['id', 'email', 'first_name', 'last_name'] }
      ]
    });
    if (!qrCode) return res.status(404).json({ success: false, message: 'QR Code not found.' });
    res.json({ success: true, data: qrCode });
  } catch (error) { next(error); }
};

exports.unbind = async (req, res, next) => {
  try {
    const qrCode = await QrCode.findByPk(req.params.id);
    if (!qrCode) return res.status(404).json({ success: false, message: 'QR Code not found.' });

    const prevUserId = qrCode.bound_user_id;
    await qrCode.update({
      bound_user_id: null,
      status: 'active',
      bound_at: null
    });

    if (AuditLog) {
      await AuditLog.create({
        user_id: req.user.id,
        action: 'qr_unbound',
        entity_type: 'qr_code',
        entity_id: qrCode.id,
        details: { code: qrCode.code, previous_bound_user_id: prevUserId },
        ip_address: req.ip
      });
    }

    res.json({ success: true, message: 'QR Code unbound successfully.', data: qrCode });
  } catch (error) { next(error); }
};

exports.revoke = async (req, res, next) => {
  try {
    const qrCode = await QrCode.findByPk(req.params.id);
    if (!qrCode) return res.status(404).json({ success: false, message: 'QR Code not found.' });

    await qrCode.update({ status: 'inactive' });

    if (AuditLog) {
      await AuditLog.create({
        user_id: req.user.id,
        action: 'qr_revoked',
        entity_type: 'qr_code',
        entity_id: qrCode.id,
        details: { code: qrCode.code },
        ip_address: req.ip
      });
    }

    res.json({ success: true, message: 'QR Code revoked successfully.', data: qrCode });
  } catch (error) { next(error); }
};
