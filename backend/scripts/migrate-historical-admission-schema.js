require('dotenv').config();
const { DataTypes } = require('sequelize');
const sequelize = require('../src/config/db');

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1']);

const patientColumns = {
  hospital_code: { type: DataTypes.STRING(32), allowNull: true },
  hospital_record_number: { type: DataTypes.STRING(40), allowNull: true },
  legacy_health_record_number: { type: DataTypes.STRING(40), allowNull: true },
  occupation: { type: DataTypes.STRING(100), allowNull: true },
  place_of_birth: { type: DataTypes.STRING(150), allowNull: true },
  religion: { type: DataTypes.STRING(100), allowNull: true },
  nationality: { type: DataTypes.STRING(100), allowNull: true },
  next_of_kin: { type: DataTypes.STRING(150), allowNull: true },
  relationship: { type: DataTypes.STRING(100), allowNull: true },
  emergency_contact_address: { type: DataTypes.TEXT, allowNull: true },
  category_of_patient: { type: DataTypes.STRING(100), allowNull: true },
};

const admissionColumns = {
  source_document: { type: DataTypes.STRING(255), allowNull: true },
  source_record_key: { type: DataTypes.STRING(80), allowNull: true },
  source_record_number: { type: DataTypes.INTEGER, allowNull: true },
  source_ward: { type: DataTypes.STRING(150), allowNull: true },
  source_service: { type: DataTypes.STRING(100), allowNull: true },
  source_admitting_physician: { type: DataTypes.STRING(200), allowNull: true },
  source_admitting_clerk: { type: DataTypes.STRING(200), allowNull: true },
  source_disposition: { type: DataTypes.STRING(100), allowNull: true },
  source_result: { type: DataTypes.STRING(100), allowNull: true },
  source_health_insurance_name: { type: DataTypes.STRING(150), allowNull: true },
  source_icd_rvu_code: { type: DataTypes.STRING(150), allowNull: true },
  source_total_days: { type: DataTypes.INTEGER, allowNull: true },
  age_at_admission: { type: DataTypes.INTEGER, allowNull: true },
  occupation: { type: DataTypes.STRING(100), allowNull: true },
  place_of_birth: { type: DataTypes.STRING(150), allowNull: true },
  religion: { type: DataTypes.STRING(100), allowNull: true },
  nationality: { type: DataTypes.STRING(100), allowNull: true },
  next_of_kin: { type: DataTypes.STRING(150), allowNull: true },
  relationship: { type: DataTypes.STRING(100), allowNull: true },
  emergency_contact_address: { type: DataTypes.TEXT, allowNull: true },
  category_of_patient: { type: DataTypes.STRING(100), allowNull: true },
};

function assertMigrationTarget() {
  const host = String(sequelize.config.host || '').toLowerCase();
  if (!LOCAL_HOSTS.has(host)) {
    throw new Error('Schema migration refused: the configured database is not local.');
  }
  if (sequelize.getDialect() !== 'mysql') {
    throw new Error('Schema migration requires MySQL.');
  }
  const productionApproved = process.env.PMED_ALLOW_PRODUCTION_SCHEMA_MIGRATION === '1';
  if (process.env.NODE_ENV === 'production' && !productionApproved) {
    throw new Error('Schema migration refused: production requires explicit approval.');
  }
  if (productionApproved && process.env.NODE_ENV !== 'production') {
    throw new Error('Schema migration refused: explicit approval requires NODE_ENV=production.');
  }
}

async function addMissingColumns(queryInterface, tableName, columns) {
  const existing = await queryInterface.describeTable(tableName);
  for (const [name, definition] of Object.entries(columns)) {
    if (!existing[name]) {
      await queryInterface.addColumn(tableName, name, definition);
      console.log(`Added ${tableName}.${name}`);
    }
  }
}

async function addUniqueIndexIfMissing(queryInterface, tableName, indexName, fields) {
  const indexes = await queryInterface.showIndex(tableName);
  if (!indexes.some(index => index.name === indexName)) {
    await queryInterface.addIndex(tableName, fields, { name: indexName, unique: true });
    console.log(`Added index ${indexName}`);
  }
}

function getEnumValues(type) {
  const values = String(type).match(/'((?:[^']|'')*)'/g);
  if (!String(type).toUpperCase().startsWith('ENUM(') || !values) {
    throw new Error(`Expected an ENUM column, received: ${type}`);
  }
  return values.map(value => value.slice(1, -1).replace(/''/g, "'"));
}

async function migrate() {
  assertMigrationTarget();
  await sequelize.authenticate();
  const queryInterface = sequelize.getQueryInterface();

  await addMissingColumns(queryInterface, 'patients', patientColumns);
  await addMissingColumns(queryInterface, 'admissions', admissionColumns);

  const patientType = (await queryInterface.describeTable('patients')).patient_type;
  const patientTypeValues = getEnumValues(patientType.type);
  if (!patientTypeValues.includes('discharged') || patientType.defaultValue !== 'outpatient') {
    if (!patientTypeValues.includes('discharged')) patientTypeValues.push('discharged');
    const enumValuesSql = patientTypeValues
      .map(value => `'${value.replace(/'/g, "''")}'`)
      .join(',');
    const nullableSql = patientType.allowNull ? 'NULL' : 'NOT NULL';
    await sequelize.query(
      `ALTER TABLE patients MODIFY COLUMN \`patient_type\` ENUM(${enumValuesSql}) ${nullableSql} DEFAULT 'outpatient'`
    );
    console.log('Updated patients.patient_type to support historical discharges.');
  }

  const admissions = await queryInterface.describeTable('admissions');
  for (const column of ['room_id', 'admitted_by', 'attending_doctor_id']) {
    if (admissions[column] && !admissions[column].allowNull) {
      await sequelize.query(`ALTER TABLE admissions MODIFY COLUMN \`${column}\` INTEGER NULL`);
      console.log(`Made admissions.${column} nullable for historical records`);
    }
  }

  await addUniqueIndexIfMissing(
    queryInterface,
    'patients',
    'patients_hospital_record_unique',
    ['hospital_code', 'hospital_record_number']
  );
  await addUniqueIndexIfMissing(
    queryInterface,
    'admissions',
    'admissions_source_record_key_unique',
    ['source_record_key']
  );

  console.log('Local historical-admission schema is ready.');
}

migrate()
  .catch(error => {
    console.error('Historical-admission schema migration failed:', error.stack || error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await sequelize.close();
  });
