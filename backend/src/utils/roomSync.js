const { Room, Bed } = require('../models');

/**
 * Recompute and persist Room.is_occupied from its active Beds.
 * Flexible rooms (e.g., Mangyan Ward) stay marked available so multiple admissions can share space.
 */
async function syncRoomOccupancy(roomId, transaction = null) {
  if (!roomId) return null;
  const room = await Room.findByPk(roomId, { transaction });
  if (!room) return null;

  if (room.is_flexible) {
    if (room.is_occupied) {
      await room.update({ is_occupied: false }, { transaction });
    }
    return room;
  }

  const activeBeds = await Bed.findAll({
    where: { room_id: roomId, is_active: true },
    transaction,
  });

  if (activeBeds.length > 0) {
    const allOccupied = activeBeds.every((b) => Boolean(b.is_occupied));
    if (room.is_occupied !== allOccupied) {
      await room.update({ is_occupied: allOccupied }, { transaction });
    }
  }
  return room;
}

module.exports = { syncRoomOccupancy };
