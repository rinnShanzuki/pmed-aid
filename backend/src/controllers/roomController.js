const { Room, Bed, Admission, Patient, User } = require('../models');
const { Op } = require('sequelize');
const { validationResult } = require('express-validator');
const { getIo } = require('../socket');
const { syncRoomOccupancy } = require('../utils/roomSync');

exports.create = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ success: false, errors: errors.array() });

    const existing = await Room.findOne({ where: { room_number: req.body.room_number } });
    if (existing) return res.status(409).json({ success: false, message: 'Room number already exists.' });

    const { beds, ...roomPayload } = req.body;
    const room = await Room.create(roomPayload);

    if (Array.isArray(beds) && beds.length > 0 && !room.is_flexible) {
      await Bed.bulkCreate(
        beds.map((b) => ({
          room_id: room.id,
          bed_number: typeof b === 'string' ? b : b.bed_number,
          notes: typeof b === 'object' ? b.notes || null : null,
        }))
      );
    }

    const fullRoom = await Room.findByPk(room.id, {
      include: [{ model: Bed, as: 'beds', where: { is_active: true }, required: false }],
    });
    res.status(201).json({ success: true, data: fullRoom });
  } catch (error) { next(error); }
};

exports.getAll = async (req, res, next) => {
  try {
    const where = {};
    if (req.query.include_inactive !== 'true') where.is_active = true;
    if (req.query.room_type) where.room_type = req.query.room_type;
    if (req.query.is_occupied !== undefined) where.is_occupied = req.query.is_occupied === 'true';

    const rooms = await Room.findAll({
      where,
      include: [
        {
          model: Bed,
          as: 'beds',
          where: { is_active: true },
          required: false,
          order: [['bed_number', 'ASC']],
        },
        {
          model: Admission,
          as: 'admissions',
          where: { status: { [Op.in]: ['admitted', 'pending_transfer'] } },
          required: false,
          attributes: ['id', 'patient_id', 'bed_id', 'attending_doctor_id', 'admission_date', 'status'],
          include: [
            { model: Patient, as: 'patient', attributes: ['id', 'first_name', 'last_name', 'age', 'gender'] },
            { model: User, as: 'doctor', attributes: ['id', 'first_name', 'last_name'] },
            { model: Bed, as: 'bed', attributes: ['id', 'bed_number'] },
          ],
        },
      ],
      order: [['room_number', 'ASC'], [{ model: Bed, as: 'beds' }, 'id', 'ASC']],
    });
    res.json({ success: true, data: rooms });
  } catch (error) { next(error); }
};

exports.getAvailable = async (req, res, next) => {
  try {
    const rooms = await Room.findAll({
      where: {
        is_active: true,
        [Op.or]: [{ is_occupied: false }, { is_flexible: true }],
      },
      include: [
        {
          model: Bed,
          as: 'beds',
          where: { is_active: true, is_occupied: false },
          required: false,
        },
      ],
      order: [['room_type', 'ASC'], ['room_number', 'ASC'], [{ model: Bed, as: 'beds' }, 'id', 'ASC']],
    });
    res.json({ success: true, data: rooms });
  } catch (error) { next(error); }
};

exports.getById = async (req, res, next) => {
  try {
    const room = await Room.findByPk(req.params.id);
    if (!room) return res.status(404).json({ success: false, message: 'Room not found.' });
    res.json({ success: true, data: room });
  } catch (error) { next(error); }
};

exports.update = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, message: errors.array()[0]?.msg || 'Validation failed.', errors: errors.array() });
    }

    const room = await Room.findByPk(req.params.id);
    if (!room) return res.status(404).json({ success: false, message: 'Room not found.' });

    if (req.body.room_number !== undefined && req.body.room_number.trim() !== room.room_number) {
      const existing = await Room.findOne({ where: { room_number: req.body.room_number.trim() } });
      if (existing) return res.status(409).json({ success: false, message: 'Room number already exists.' });
    }

    await room.update(req.body);
    try {
      const io = getIo();
      if (io) io.emit('room:updated', { room_id: room.id, timestamp: new Date() });
    } catch (_) {}
    res.json({ success: true, data: room });
  } catch (error) { next(error); }
};

exports.delete = async (req, res, next) => {
  try {
    const room = await Room.findByPk(req.params.id);
    if (!room) return res.status(404).json({ success: false, message: 'Room not found.' });

    if (room.is_occupied) {
      return res.status(400).json({ success: false, message: 'Cannot delete an occupied room.' });
    }

    await room.destroy();
    res.json({ success: true, message: 'Room deleted successfully.' });
  } catch (error) { next(error); }
};

exports.addBed = async (req, res, next) => {
  try {
    const room = await Room.findByPk(req.params.id);
    if (!room) return res.status(404).json({ success: false, message: 'Room not found.' });

    const bedNumber = String(req.body.bed_number || '').trim();
    if (!bedNumber) return res.status(400).json({ success: false, message: 'Bed number/label is required.' });

    const existing = await Bed.findOne({ where: { room_id: room.id, bed_number: bedNumber } });
    if (existing) return res.status(409).json({ success: false, message: 'Bed already exists in this room.' });

    const bed = await Bed.create({
      room_id: room.id,
      bed_number: bedNumber,
      notes: req.body.notes || null,
    });

    await syncRoomOccupancy(room.id);
    res.status(201).json({ success: true, data: bed });
  } catch (error) { next(error); }
};

exports.updateBed = async (req, res, next) => {
  try {
    const bed = await Bed.findByPk(req.params.bedId);
    if (!bed) return res.status(404).json({ success: false, message: 'Bed not found.' });

    await bed.update({
      ...(req.body.bed_number !== undefined && { bed_number: String(req.body.bed_number).trim() }),
      ...(req.body.is_occupied !== undefined && { is_occupied: Boolean(req.body.is_occupied) }),
      ...(req.body.is_active !== undefined && { is_active: Boolean(req.body.is_active) }),
      ...(req.body.notes !== undefined && { notes: req.body.notes }),
    });

    await syncRoomOccupancy(bed.room_id);
    res.json({ success: true, data: bed });
  } catch (error) { next(error); }
};

exports.deleteBed = async (req, res, next) => {
  try {
    const bed = await Bed.findByPk(req.params.bedId);
    if (!bed) return res.status(404).json({ success: false, message: 'Bed not found.' });
    if (bed.is_occupied) return res.status(400).json({ success: false, message: 'Cannot delete an occupied bed.' });

    const roomId = bed.room_id;
    await bed.destroy();
    await syncRoomOccupancy(roomId);
    res.json({ success: true, message: 'Bed deleted successfully.' });
  } catch (error) { next(error); }
};
