const { DataTypes, Model } = require('sequelize');
const sequelize = require('../config/db');

class Prescription extends Model { }

Prescription.init(
  {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    admission_id: { type: DataTypes.INTEGER, allowNull: true },
    consultation_id: { type: DataTypes.INTEGER, allowNull: true },
    patient_id: { type: DataTypes.INTEGER, allowNull: false },
    doctor_id: { type: DataTypes.INTEGER, allowNull: false },
    type: {
      type: DataTypes.ENUM('outpatient', 'in_hospital', 'discharge'),
      allowNull: false,
      defaultValue: 'in_hospital',
    },
    status: {
      type: DataTypes.ENUM('active', 'completed', 'cancelled', 'pending_encoding'),
      allowNull: false,
      defaultValue: 'active',
    },
    prescribed_time: { type: DataTypes.TIME, allowNull: true },
    notes: { type: DataTypes.TEXT, allowNull: true },
    dispensed: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    dispensed_at: { type: DataTypes.DATE, allowNull: true },
  },
  {
    sequelize,
    modelName: 'Prescription',
    tableName: 'prescriptions',
    indexes: [
      { fields: ['patient_id'] },
      { fields: ['admission_id'] },
      { fields: ['consultation_id'] },
      { fields: ['status'] },
      { fields: ['type'] },
    ],
  }
);

module.exports = Prescription;
