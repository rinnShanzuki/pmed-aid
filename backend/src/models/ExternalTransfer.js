const { DataTypes, Model } = require('sequelize');
const sequelize = require('../config/db');

class ExternalTransfer extends Model {}

ExternalTransfer.init(
  {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    admission_id: { type: DataTypes.INTEGER, allowNull: false },
    patient_id: { type: DataTypes.INTEGER, allowNull: false },
    destination_hospital: { type: DataTypes.STRING(200), allowNull: false },
    referral_reason: { type: DataTypes.TEXT, allowNull: false },
    status: {
      type: DataTypes.ENUM('pending_confirmation', 'transferred', 'cancelled'),
      allowNull: false,
      defaultValue: 'pending_confirmation',
    },
    approving_doctor_id: { type: DataTypes.INTEGER, allowNull: false },
    prepared_by: { type: DataTypes.INTEGER, allowNull: true },
    confirmed_by: { type: DataTypes.INTEGER, allowNull: true },
    clinical_summary: { type: DataTypes.TEXT, allowNull: true },
    medications_endorsed: { type: DataTypes.TEXT, allowNull: true },
    lab_results_attached: { type: DataTypes.TEXT, allowNull: true },
    vital_signs_at_transfer: { type: DataTypes.JSON, allowNull: true },
    endorsement_notes: { type: DataTypes.TEXT, allowNull: true },
    requested_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    confirmed_at: { type: DataTypes.DATE, allowNull: true },
    transferred_at: { type: DataTypes.DATE, allowNull: true },
  },
  {
    sequelize,
    modelName: 'ExternalTransfer',
    tableName: 'external_transfers',
    indexes: [
      { fields: ['admission_id'] },
      { fields: ['patient_id'] },
      { fields: ['status'] },
      { fields: ['requested_at'] },
    ],
  }
);

module.exports = ExternalTransfer;
