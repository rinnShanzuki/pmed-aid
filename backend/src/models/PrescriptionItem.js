const { DataTypes, Model } = require('sequelize');
const sequelize = require('../config/db');

class PrescriptionItem extends Model { }

PrescriptionItem.init(
  {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    prescription_id: { type: DataTypes.INTEGER, allowNull: false },
    medication_name: { type: DataTypes.STRING(255), allowNull: false },
    dosage: { type: DataTypes.STRING(100), allowNull: false },
    frequency: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
    frequency_unit: {
      type: DataTypes.ENUM('hourly', 'daily', 'weekly'),
      allowNull: false,
      defaultValue: 'daily',
    },
    duration: { type: DataTypes.STRING(50), allowNull: false, defaultValue: '1 Day' },
    route: { type: DataTypes.STRING(50), allowNull: false, defaultValue: 'oral' },
    start_time: { type: DataTypes.TIME, allowNull: true },
    interval_hours: { type: DataTypes.FLOAT, allowNull: true },
    instructions: { type: DataTypes.TEXT, allowNull: true },
    start_date: { type: DataTypes.DATE, allowNull: true },
    end_date: { type: DataTypes.DATE, allowNull: true },
    status: {
      type: DataTypes.ENUM('active', 'completed', 'discontinued'),
      allowNull: false,
      defaultValue: 'active',
    },
    dispensed: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    dispensed_at: { type: DataTypes.DATE, allowNull: true },
    bought_outside: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  },
  {
    sequelize,
    modelName: 'PrescriptionItem',
    tableName: 'prescription_items',
    indexes: [{ fields: ['prescription_id'] }],
  }
);

module.exports = PrescriptionItem;
