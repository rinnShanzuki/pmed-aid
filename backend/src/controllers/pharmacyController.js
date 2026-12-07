const { Medication, Prescription, PrescriptionItem, Patient, User, AuditLog } = require('../models');
const { validationResult } = require('express-validator');
const { Op } = require('sequelize');
const sequelize = require('../config/db');

// ─── Get all medications (inventory list) ────────────────────────────────
exports.getInventory = async (req, res, next) => {
  try {
    const where = {};
    if (req.query.status) where.status = req.query.status;
    if (req.query.search) {
      where[Op.or] = [
        { name: { [Op.like]: `%${req.query.search}%` } },
        { generic_name: { [Op.like]: `%${req.query.search}%` } },
        { category: { [Op.like]: `%${req.query.search}%` } },
      ];
    }

    const medications = await Medication.findAll({
      where,
      order: [['name', 'ASC']],
    });

    // Summary stats
    const totalItems = medications.length;
    const totalStock = medications.reduce((sum, m) => sum + m.stock, 0);
    const outOfStock = medications.filter(m => m.stock === 0 || m.status === 'out_of_stock').length;
    const lowStock = medications.filter(m => m.stock > 0 && m.stock <= 10).length;

    res.json({
      success: true,
      data: {
        medications,
        summary: { totalItems, totalStock, outOfStock, lowStock },
      },
    });
  } catch (error) { next(error); }
};

// ─── Get pending pickups (in-hospital & discharge prescriptions awaiting dispensing) ──
exports.getPendingPickups = async (req, res, next) => {
  try {
    const typeFilter = req.query.type
      ? { type: req.query.type }
      : { type: { [Op.in]: ['discharge', 'in_hospital'] } };

    const prescriptions = await Prescription.findAll({
      where: {
        ...typeFilter,
        status: 'active',
        dispensed: false,
      },
      include: [
        {
          model: Patient, as: 'patient',
          attributes: ['id', 'first_name', 'last_name', 'date_of_birth'],
        },
        {
          model: User, as: 'doctor',
          attributes: ['id', 'first_name', 'last_name'],
        },
        {
          model: PrescriptionItem, as: 'items',
          attributes: ['id', 'medication_name', 'dosage', 'frequency', 'frequency_unit', 'duration', 'route', 'instructions', 'status', 'dispensed', 'dispensed_at'],
          separate: true,
        },
      ],
      order: [['created_at', 'DESC']],
    });

    // Filter to only prescriptions that have at least 1 undispensed active item
    const pending = prescriptions.filter(p =>
      p.items && p.items.length > 0 && p.items.some(item => !item.dispensed && item.status !== 'discontinued')
    );

    res.json({ success: true, data: pending });
  } catch (error) { 
    console.error('Pharmacy getPendingPickups error:', error);
    next(error); 
  }
};

// ─── Dispense medication (deduct stock) ──────────────────────────────────
exports.dispenseMedication = async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ success: false, message: errors.array()[0]?.msg || 'Validation failed.', errors: errors.array() });
  }

  const t = await sequelize.transaction();
  try {
    const { prescription_item_id, medication_id } = req.body;
    const quantity = parseInt(req.body.quantity, 10);

    if (!prescription_item_id || !medication_id || !Number.isInteger(quantity) || quantity <= 0) {
      await t.rollback();
      return res.status(400).json({ success: false, message: 'prescription_item_id, medication_id, and a positive integer quantity are required.' });
    }

    // 1. Find the inventory medication
    const medication = await Medication.findByPk(medication_id, { transaction: t });
    if (!medication) {
      await t.rollback();
      return res.status(404).json({ success: false, message: 'Medication not found in inventory.' });
    }

    if (medication.stock < quantity) {
      await t.rollback();
      return res.status(400).json({
        success: false,
        message: `Insufficient stock. Available: ${medication.stock}, Requested: ${quantity}.`,
      });
    }

    // 2. Deduct stock
    const newStock = medication.stock - quantity;
    await medication.update(
      { stock: newStock, status: newStock === 0 ? 'out_of_stock' : medication.status },
      { transaction: t }
    );

    // 3. Mark the prescription item as dispensed (preserve regimen status as active until course completes)
    const prescriptionItem = await PrescriptionItem.findByPk(prescription_item_id, { transaction: t });
    if (!prescriptionItem) {
      await t.rollback();
      return res.status(404).json({ success: false, message: 'Prescription item not found.' });
    }
    const dispensedAt = new Date();
    await prescriptionItem.update({ dispensed: true, dispensed_at: dispensedAt }, { transaction: t });

    // 4. Check if all items in the prescription are dispensed → mark parent prescription as dispensed
    const siblingItems = await PrescriptionItem.findAll({
      where: { prescription_id: prescriptionItem.prescription_id },
      transaction: t,
    });
    const allDispensed = siblingItems.every(item =>
      item.id === prescription_item_id || item.dispensed || item.status === 'discontinued'
    );
    if (allDispensed) {
      await Prescription.update(
        { dispensed: true, dispensed_at: dispensedAt },
        { where: { id: prescriptionItem.prescription_id }, transaction: t }
      );
    }

    // 5. Audit log
    await AuditLog.create({
      user_id: req.user.id,
      action: 'medication_dispensed',
      entity_type: 'medication',
      entity_id: medication.id,
      details: {
        prescription_item_id,
        medication_name: medication.name,
        quantity_dispensed: quantity,
        remaining_stock: newStock,
      },
      ip_address: req.ip,
    }, { transaction: t });

    await t.commit();

    try {
      const { getIo } = require('../socket');
      const io = getIo();
      if (io) {
        io.emit('pharmacy:dispensed', {
          medication_id: medication.id,
          medication_name: medication.name,
          new_stock: newStock,
          prescription_item_id,
          prescription_id: prescriptionItem.prescription_id,
        });

        io.emit('pharmacy:inventory_changed', {
          action: 'dispensed',
          medication_id: medication.id,
          new_stock: newStock,
          timestamp: new Date()
        });

        // Broadcast full updated prescription so Doctor, Info Desk & Patient Record sync in real-time
        const updatedRx = await Prescription.findByPk(prescriptionItem.prescription_id, {
          include: [
            { model: Patient, as: 'patient' },
            { model: User, as: 'doctor' },
            { model: PrescriptionItem, as: 'items' },
          ],
        });
        if (updatedRx) {
          io.emit('prescription:updated', {
            prescription: updatedRx,
            timestamp: new Date()
          });
        }
      }
    } catch (_) {}

    res.json({
      success: true,
      message: `Dispensed ${quantity} unit(s) of ${medication.name}. Remaining stock: ${newStock}.`,
      data: { medication, prescriptionItem, remaining_stock: newStock },
    });
  } catch (error) {
    await t.rollback();
    next(error);
  }
};

// ─── Restock medication ──────────────────────────────────────────────────
exports.restockMedication = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, message: errors.array()[0]?.msg || 'Validation failed.', errors: errors.array() });
    }

    const { id } = req.params;
    const quantity = parseInt(req.body.quantity, 10);

    if (!Number.isInteger(quantity) || quantity <= 0) {
      return res.status(400).json({ success: false, message: 'A positive whole-number quantity is required.' });
    }

    const medication = await Medication.findByPk(id);
    if (!medication) {
      return res.status(404).json({ success: false, message: 'Medication not found.' });
    }

    const newStock = medication.stock + quantity;
    await medication.update({
      stock: newStock,
      status: newStock > 0 ? 'active' : medication.status,
    });

    await AuditLog.create({
      user_id: req.user.id,
      action: 'medication_restocked',
      entity_type: 'medication',
      entity_id: medication.id,
      details: {
        medication_name: medication.name,
        quantity_added: quantity,
        new_stock: newStock,
      },
      ip_address: req.ip,
    });

    try {
      const { getIo } = require('../socket');
      const io = getIo();
      if (io) {
        io.emit('pharmacy:restocked', {
          medication_id: medication.id,
          medication_name: medication.name,
          new_stock: newStock,
          timestamp: new Date()
        });
        io.emit('pharmacy:inventory_changed', {
          action: 'restocked',
          medication_id: medication.id,
          new_stock: newStock,
          timestamp: new Date()
        });
      }
    } catch (_) {}

    res.json({
      success: true,
      message: `Restocked ${quantity} unit(s) of ${medication.name}. New stock: ${newStock}.`,
      data: medication,
    });
  } catch (error) { next(error); }
};
