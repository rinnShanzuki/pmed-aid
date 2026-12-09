const { DataTypes, Model } = require('sequelize');
const sequelize = require('../config/db');

class NurseSchedule extends Model {}

NurseSchedule.init(
  {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    schedule_date: { type: DataTypes.DATEONLY, allowNull: false },
    nurse_id: { type: DataTypes.INTEGER, allowNull: false },
    shift: {
      type: DataTypes.ENUM('morning', 'afternoon', 'night'),
      allowNull: false,
      defaultValue: 'morning',
    },
    duty_role: {
      type: DataTypes.ENUM('Medication Nurse', 'Nurse Attendant', 'Charge Nurse'),
      allowNull: false,
      defaultValue: 'Medication Nurse',
    },
    duty_roles: {
      type: DataTypes.JSON,
      allowNull: true,
    },
    status: {
      type: DataTypes.ENUM('scheduled', 'active', 'cancelled'),
      allowNull: false,
      defaultValue: 'scheduled',
    },
    notes: { type: DataTypes.STRING(255), allowNull: true },
    activated_at: { type: DataTypes.DATE, allowNull: true },
    ended_at: { type: DataTypes.DATE, allowNull: true },
    created_by: { type: DataTypes.INTEGER, allowNull: true },
  },
  {
    sequelize,
    modelName: 'NurseSchedule',
    tableName: 'nurse_schedules',
    indexes: [
      { fields: ['schedule_date'] },
      { fields: ['nurse_id'] },
      { fields: ['shift'] },
      { fields: ['status'] },
    ],
  }
);

module.exports = NurseSchedule;
