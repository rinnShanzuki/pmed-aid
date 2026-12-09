const { User } = require('../models');
const { validationResult } = require('express-validator');
const { formatNurseRoles } = require('../middlewares/chargeNurseGuard');
const { Op } = require('sequelize');

exports.getAll = async (req, res, next) => {
  try {
    const where = {};
    if (req.query.role) where.role = req.query.role;
    if (req.query.is_active !== undefined) where.is_active = req.query.is_active === 'true';
    if (req.query.search) {
      where[Op.or] = [
        { first_name: { [Op.like]: `%${req.query.search}%` } },
        { last_name: { [Op.like]: `%${req.query.search}%` } },
        { email: { [Op.like]: `%${req.query.search}%` } },
      ];
    }

    const users = await User.findAll({ where, order: [['created_at', 'DESC']] });
    res.json({ success: true, data: users });
  } catch (error) { next(error); }
};

exports.getById = async (req, res, next) => {
  try {
    const user = await User.findByPk(req.params.id);
    if (!user) return res.status(404).json({ success: false, message: 'User not found.' });
    res.json({ success: true, data: user });
  } catch (error) { next(error); }
};

exports.createUser = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, message: errors.array()[0]?.msg || 'Validation failed.', errors: errors.array() });
    }

    const first_name = String(req.body.first_name || '').trim();
    const last_name = String(req.body.last_name || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const { password, role, is_active } = req.body;
    const department = role === 'doctor'
      ? String(req.body.department || '').trim()
      : (req.body.department ? String(req.body.department).trim() : 'General');
    const staff_position = role === 'nurse' && req.body.staff_position
      ? formatNurseRoles(req.body.staff_position)
      : null;

    const existing = await User.findOne({ where: { email } });
    if (existing) return res.status(400).json({ success: false, message: 'Email already in use.' });

    const user = await User.create({ first_name, last_name, email, password, role, department, staff_position, is_active });

    const { notifyAdmin } = require('../utils/notificationHelper');
    await notifyAdmin({
      type: 'system',
      title: 'New Staff User Created',
      message: `${first_name} ${last_name} (${role}) has been added to the system.`,
      priority: 'low'
    });

    res.status(201).json({ success: true, data: user });
  } catch (error) { next(error); }
};

exports.update = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, message: errors.array()[0]?.msg || 'Validation failed.', errors: errors.array() });
    }

    const user = await User.findByPk(req.params.id);
    if (!user) return res.status(404).json({ success: false, message: 'User not found.' });

    const updates = {};
    if (req.body.first_name !== undefined) updates.first_name = String(req.body.first_name).trim();
    if (req.body.last_name !== undefined) updates.last_name = String(req.body.last_name).trim();
    if (req.body.email !== undefined) {
      const normalizedEmail = String(req.body.email).trim().toLowerCase();
      if (normalizedEmail !== user.email) {
        const conflict = await User.findOne({ where: { email: normalizedEmail } });
        if (conflict) return res.status(400).json({ success: false, message: 'Email already in use.' });
      }
      updates.email = normalizedEmail;
    }
    if (req.body.role !== undefined) updates.role = req.body.role;
    const nextRole = req.body.role || user.role;
    if (req.body.staff_position !== undefined) {
      updates.staff_position = nextRole === 'nurse' && req.body.staff_position
        ? formatNurseRoles(req.body.staff_position)
        : null;
    } else if (req.body.role !== undefined && req.body.role !== 'nurse') {
      updates.staff_position = null;
    }
    if (req.body.department !== undefined) {
      updates.department = (req.body.role || user.role) === 'doctor'
        ? String(req.body.department).trim()
        : 'General';
    } else if (req.body.role !== undefined && req.body.role !== 'doctor' && user.role === 'doctor') {
      updates.department = 'General';
    }
    if (req.body.is_active !== undefined) updates.is_active = req.body.is_active;
    if (req.body.password) updates.password = req.body.password;

    await user.update(updates);

    res.json({ success: true, data: user });
  } catch (error) { next(error); }
};

exports.delete = async (req, res, next) => {
  try {
    const user = await User.findByPk(req.params.id);
    if (!user) return res.status(404).json({ success: false, message: 'User not found.' });

    await user.update({ is_active: false });
    res.json({ success: true, message: 'User deactivated.', data: user });
  } catch (error) { next(error); }
};
