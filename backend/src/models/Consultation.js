const { DataTypes, Model } = require('sequelize');
const sequelize = require('../config/db');

class Consultation extends Model { }

Consultation.init(
  {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    patient_id: { type: DataTypes.INTEGER, allowNull: false },
    doctor_id: { type: DataTypes.INTEGER, allowNull: false },
    status: {
      type: DataTypes.ENUM('waiting', 'in_session', 'completed', 'admitted'),
      allowNull: false,
      defaultValue: 'waiting',
    },
    scheduled_time: { type: DataTypes.DATE, allowNull: true },
    admission_required: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    admission_id: { type: DataTypes.INTEGER, allowNull: true },
    department: { type: DataTypes.STRING(255), allowNull: true },
    diagnosis: { type: DataTypes.TEXT, allowNull: true },
    notes: { type: DataTypes.TEXT, allowNull: true },
    doctor_notes: { type: DataTypes.TEXT, allowNull: true },
    chief_complaint: { type: DataTypes.TEXT, allowNull: true },
    vital_signs: { type: DataTypes.JSON, allowNull: true },
    next_consultation_date: { type: DataTypes.DATE, allowNull: true },
    consultation_type: {
      type: DataTypes.ENUM('opd', 'inpatient_initial', 'inpatient_followup'),
      allowNull: false,
      defaultValue: 'inpatient_initial',
    },
    admitting_diagnosis: { type: DataTypes.TEXT, allowNull: true },
    treatment_plan: { type: DataTypes.TEXT, allowNull: true },
    progress_notes: { type: DataTypes.TEXT, allowNull: true },
    history_physical_exam: { type: DataTypes.JSON, allowNull: true },
    review_of_system: { type: DataTypes.JSON, allowNull: true },
    doctor_orders: { type: DataTypes.JSON, allowNull: true },
    referring_doctor_id: { type: DataTypes.INTEGER, allowNull: true },
  },
  {
    sequelize,
    modelName: 'Consultation',
    tableName: 'consultations',
    indexes: [
      { fields: ['patient_id'] },
      { fields: ['doctor_id'] },
      { fields: ['status'] },
      { fields: ['admission_required'] },
      { fields: ['admission_id'] },
    ],
  }
);

module.exports = Consultation;
