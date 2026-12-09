require('dotenv').config();
const app = require('./app');
const { sequelize } = require('./models');
const { startMonitor } = require('./cron/adherenceMonitor');
const { startIntakeWorker } = require('./cron/patientIntakeWorker');
const PORT = process.env.PORT || 5000;

async function ensureSchemaColumns() {
  const migrations = [
    { table: 'prescriptions', column: 'dispensed', ddl: 'TINYINT(1) NOT NULL DEFAULT 0' },
    { table: 'prescriptions', column: 'dispensed_at', ddl: 'DATETIME NULL' },
    { table: 'prescription_items', column: 'dispensed', ddl: 'TINYINT(1) NOT NULL DEFAULT 0' },
    { table: 'prescription_items', column: 'dispensed_at', ddl: 'DATETIME NULL' },
    { table: 'nurse_schedules', column: 'duty_roles', ddl: 'JSON NULL' },
    { table: 'consultations', column: 'history_physical_exam', ddl: 'JSON NULL' },
    { table: 'consultations', column: 'review_of_system', ddl: 'JSON NULL' },
    { table: 'consultations', column: 'doctor_orders', ddl: 'JSON NULL' },
    { table: 'admissions', column: 'side_drip', ddl: 'VARCHAR(255) NULL' },
    { table: 'admissions', column: 'contraptions', ddl: 'JSON NULL' },
    { table: 'admissions', column: 'special_endorsement', ddl: 'TEXT NULL' },
    { table: 'admissions', column: 'discharge_disposition', ddl: 'VARCHAR(100) NULL' },
    { table: 'admissions', column: 'complication', ddl: 'TEXT NULL' },
    { table: 'admissions', column: 'surgical_procedure', ddl: 'TEXT NULL' },
    { table: 'admissions', column: 'icd_code', ddl: 'VARCHAR(150) NULL' },
    { table: 'admissions', column: 'discharge_slip_data', ddl: 'JSON NULL' },
  ];

  let addedAny = false;
  for (const m of migrations) {
    const [cols] = await sequelize.query(`SHOW COLUMNS FROM \`${m.table}\` LIKE '${m.column}'`);
    if (cols.length === 0) {
      await sequelize.query(`ALTER TABLE \`${m.table}\` ADD COLUMN \`${m.column}\` ${m.ddl}`);
      addedAny = true;
    }
  }

  // Initial backfill when adding dispensing columns: mark already-completed prescriptions/items as dispensed
  if (addedAny) {
    await sequelize.query("UPDATE prescriptions SET dispensed = 1, dispensed_at = updated_at WHERE status = 'completed' AND dispensed = 0");
    await sequelize.query("UPDATE prescription_items SET dispensed = 1, dispensed_at = updated_at WHERE status = 'completed' AND dispensed = 0");
  }
}

const http = require('http');
const socket = require('./socket');

function startServer() {
  const server = http.createServer(app);
  socket.init(server);

  server.listen(PORT, () => {
    console.log(`🚀 Server running → http://localhost:${PORT}`);
    console.log(`📡 Environment: ${process.env.NODE_ENV || 'development'}`);
  });

  (async () => {
    try {
      await sequelize.authenticate();
      console.log('✅ MySQL database connected');

      await sequelize.sync();
      console.log('✅ Database models synced');

      await ensureSchemaColumns();
      console.log('✅ Schema columns verified');

      startMonitor();
      startIntakeWorker();
    } catch (error) {
      console.error('❌ Database initialization warning:', error.message);
    }
  })();
}

startServer();
