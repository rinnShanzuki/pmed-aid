const { DataTypes, Model } = require('sequelize');
const sequelize = require('../config/db');

class DoctorSchedule extends Model {}

DoctorSchedule.init(
  {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    schedule_date: { type: DataTypes.DATEONLY, allowNull: false },
    doctor_id: { type: DataTypes.INTEGER, allowNull: false },
    shift_type: {
      type: DataTypes.ENUM('24_hour', 'day', 'night'),
      allowNull: false,
      defaultValue: '24_hour',
    },
    is_reliever: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    relieved_doctor_id: { type: DataTypes.INTEGER, allowNull: true },
    status: {
      type: DataTypes.ENUM('scheduled', 'active', 'relieved', 'cancelled'),
      allowNull: false,
      defaultValue: 'scheduled',
    },
    notes: { type: DataTypes.STRING(255), allowNull: true },
    created_by: { type: DataTypes.INTEGER, allowNull: true },
  },
  {
    sequelize,
    modelName: 'DoctorSchedule',
    tableName: 'doctor_schedules',
    indexes: [
      { fields: ['schedule_date'] },
      { fields: ['doctor_id'] },
      { fields: ['status'] },
    ],
  }
);

module.exports = DoctorSchedule;
