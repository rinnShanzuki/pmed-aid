const { DataTypes, Model } = require('sequelize');
const sequelize = require('../config/db');

class Patient extends Model { }

Patient.init(
  {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    user_id: { type: DataTypes.INTEGER, allowNull: true },
    hospital_code: { type: DataTypes.STRING(32), allowNull: true },
    hospital_record_number: { type: DataTypes.STRING(40), allowNull: true },
    legacy_health_record_number: { type: DataTypes.STRING(40), allowNull: true },
    first_name: { type: DataTypes.STRING(100), allowNull: false },
    last_name: { type: DataTypes.STRING(100), allowNull: false },
    date_of_birth: { type: DataTypes.DATEONLY, allowNull: false },
    gender: { type: DataTypes.ENUM('male', 'female', 'other'), allowNull: false },
    contact_number: { type: DataTypes.STRING(20), allowNull: true },
    address: { type: DataTypes.TEXT, allowNull: true },
    civil_status: { type: DataTypes.ENUM('single', 'married', 'divorced', 'widowed'), allowNull: true },
    age: { type: DataTypes.INTEGER, allowNull: true },
    occupation: { type: DataTypes.STRING(100), allowNull: true },
    place_of_birth: { type: DataTypes.STRING(150), allowNull: true },
    religion: { type: DataTypes.STRING(100), allowNull: true },
    nationality: { type: DataTypes.STRING(100), allowNull: true, defaultValue: 'Filipino' },
    next_of_kin: { type: DataTypes.STRING(150), allowNull: true },
    relationship: { type: DataTypes.STRING(100), allowNull: true },
    emergency_contact_address: { type: DataTypes.TEXT, allowNull: true },
    category_of_patient: { type: DataTypes.STRING(100), allowNull: true },
    patient_type: { type: DataTypes.ENUM('none', 'outpatient', 'pending_admission', 'admitted', 'discharged'), defaultValue: 'outpatient' },
    status: { type: DataTypes.ENUM('active', 'inactive'), defaultValue: 'active' },
  },
  {
    sequelize,
    modelName: 'Patient',
    tableName: 'patients',
    hooks: {
      beforeSave: (patient) => {
        if (patient.date_of_birth) {
          const dob = new Date(patient.date_of_birth);
          const diff_ms = Date.now() - dob.getTime();
          const age_dt = new Date(diff_ms);
          patient.age = Math.abs(age_dt.getUTCFullYear() - 1970);
        }
      }
    },
    indexes: [
      { fields: ['user_id'] },
      { fields: ['last_name', 'first_name'] },
      {
        name: 'patients_hospital_record_unique',
        unique: true,
        fields: ['hospital_code', 'hospital_record_number'],
      },
    ],
  }
);

module.exports = Patient;
