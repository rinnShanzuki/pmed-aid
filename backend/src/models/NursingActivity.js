const { DataTypes, Model } = require('sequelize');
const sequelize = require('../config/db');

class NursingActivity extends Model {}

NursingActivity.init(
  {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    admission_id: { type: DataTypes.INTEGER, allowNull: false },
    patient_id: { type: DataTypes.INTEGER, allowNull: false },
    performed_by: { type: DataTypes.INTEGER, allowNull: false },
    staff_role_context: {
      type: DataTypes.ENUM('charge_nurse', 'medication_nurse', 'nursing_attendant', 'doctor', 'other'),
      allowNull: false,
      defaultValue: 'charge_nurse',
    },
    shift: {
      type: DataTypes.ENUM('morning', 'afternoon', 'night'),
      allowNull: false,
      defaultValue: 'morning',
    },
    activity_type: {
      type: DataTypes.ENUM(
        'oral_medication',
        'antibiotic_injection',
        'iv_fluid_start',
        'iv_fluid_replace',
        'vital_signs',
        'dar_note',
        'lab_specimen',
        'order_carryout',
        'basket_refill_check',
        'shift_endorsement'
      ),
      allowNull: false,
    },
    title: { type: DataTypes.STRING(150), allowNull: true },
    details: { type: DataTypes.JSON, allowNull: true },
    notes: { type: DataTypes.TEXT, allowNull: true },
    performed_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  },
  {
    sequelize,
    modelName: 'NursingActivity',
    tableName: 'nursing_activities',
    indexes: [
      { fields: ['admission_id'] },
      { fields: ['patient_id'] },
      { fields: ['performed_by'] },
      { fields: ['activity_type'] },
      { fields: ['performed_at'] },
    ],
  }
);

module.exports = NursingActivity;
