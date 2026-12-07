const { DataTypes, Model } = require('sequelize');
const sequelize = require('../config/db');

class RoomTransfer extends Model {}

RoomTransfer.init(
  {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    admission_id: { type: DataTypes.INTEGER, allowNull: false },
    patient_id: { type: DataTypes.INTEGER, allowNull: false },
    from_room_id: { type: DataTypes.INTEGER, allowNull: true },
    from_bed_id: { type: DataTypes.INTEGER, allowNull: true },
    to_room_id: { type: DataTypes.INTEGER, allowNull: false },
    to_bed_id: { type: DataTypes.INTEGER, allowNull: true },
    reason: { type: DataTypes.TEXT, allowNull: false },
    notes: { type: DataTypes.TEXT, allowNull: true },
    transferred_by: { type: DataTypes.INTEGER, allowNull: false },
    ordered_by: { type: DataTypes.INTEGER, allowNull: true },
    transferred_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  },
  {
    sequelize,
    modelName: 'RoomTransfer',
    tableName: 'room_transfers',
    indexes: [
      { fields: ['admission_id'] },
      { fields: ['patient_id'] },
      { fields: ['transferred_at'] },
    ],
  }
);

module.exports = RoomTransfer;
