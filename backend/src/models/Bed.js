const { DataTypes, Model } = require('sequelize');
const sequelize = require('../config/db');

class Bed extends Model {}

Bed.init(
  {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    room_id: { type: DataTypes.INTEGER, allowNull: false },
    bed_number: { type: DataTypes.STRING(30), allowNull: false },
    is_occupied: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    is_active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    notes: { type: DataTypes.STRING(255), allowNull: true },
  },
  {
    sequelize,
    modelName: 'Bed',
    tableName: 'beds',
    indexes: [
      { fields: ['room_id'] },
      { fields: ['is_occupied'] },
      { unique: true, fields: ['room_id', 'bed_number'], name: 'beds_room_bed_unique' },
    ],
  }
);

module.exports = Bed;
