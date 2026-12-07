const { Medication } = require('../models');
const { validationResult } = require('express-validator');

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
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, message: errors.array()[0]?.msg || 'Validation failed.', errors: errors.array() });
    }

    const { name, generic_name, category, stock, unit_price, status, description } = req.body;
    const medication = await Medication.create({
      name: String(name).trim(),
      generic_name: generic_name ? String(generic_name).trim() : null,
      category: category ? String(category).trim() : null,
      stock: stock ?? 0,
      unit_price: unit_price ?? 0,
      status,
      description
    });
    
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
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, message: errors.array()[0]?.msg || 'Validation failed.', errors: errors.array() });
    }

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
