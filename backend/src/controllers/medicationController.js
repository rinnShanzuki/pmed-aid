const { Medication } = require('../models');

exports.getAll = async (req, res, next) => {
  try {
    const medications = await Medication.findAll({ order: [['name', 'ASC']] });
    res.json({ success: true, data: medications });
  } catch (error) { next(error); }
};

exports.getById = async (req, res, next) => {
  try {
    const medication = await Medication.findByPk(req.params.id);
    if (!medication) return res.status(404).json({ success: false, message: 'Medication not found.' });
    res.json({ success: true, data: medication });
  } catch (error) { next(error); }
};

exports.create = async (req, res, next) => {
  try {
    const { name, generic_name, category, stock, unit_price, status, description } = req.body;
    const medication = await Medication.create({ name, generic_name, category, stock, unit_price, status, description });
    
    try {
      const { getIo } = require('../socket');
      const io = getIo();
      if (io) {
        io.emit('pharmacy:inventory_changed', { action: 'created', medication_id: medication.id, timestamp: new Date() });
      }
    } catch (_) {}

    res.status(201).json({ success: true, data: medication });
  } catch (error) { next(error); }
};

exports.update = async (req, res, next) => {
  try {
    const medication = await Medication.findByPk(req.params.id);
    if (!medication) return res.status(404).json({ success: false, message: 'Medication not found.' });
    
    await medication.update(req.body);

    try {
      const { getIo } = require('../socket');
      const io = getIo();
      if (io) {
        io.emit('pharmacy:inventory_changed', { action: 'updated', medication_id: medication.id, timestamp: new Date() });
      }
    } catch (_) {}

    res.json({ success: true, data: medication });
  } catch (error) { next(error); }
};

exports.delete = async (req, res, next) => {
  try {
    const medication = await Medication.findByPk(req.params.id);
    if (!medication) return res.status(404).json({ success: false, message: 'Medication not found.' });
    
    await medication.update({ status: 'inactive' });

    try {
      const { getIo } = require('../socket');
      const io = getIo();
      if (io) {
        io.emit('pharmacy:inventory_changed', { action: 'deactivated', medication_id: medication.id, timestamp: new Date() });
      }
    } catch (_) {}

    res.json({ success: true, message: 'Medication deactivated.', data: medication });
  } catch (error) { next(error); }
};
