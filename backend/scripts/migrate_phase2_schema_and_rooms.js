require('dotenv').config();
const { sequelize, Room, Bed } = require('../src/models');

const OFFICIAL_RUR_ROOMS = [
  {
    room_number: 'Female Ward 1',
    room_type: 'female_ward',
    capacity: 3,
    is_flexible: false,
    max_age: null,
    description: 'Female Inpatient Ward 1 (Beds 1–3)',
    beds: ['Bed 1', 'Bed 2', 'Bed 3'],
  },
  {
    room_number: 'Female Ward 2',
    room_type: 'female_ward',
    capacity: 3,
    is_flexible: false,
    max_age: null,
    description: 'Female Inpatient Ward 2 (Beds 4–6)',
    beds: ['Bed 4', 'Bed 5', 'Bed 6'],
  },
  {
    room_number: 'Male Ward 1',
    room_type: 'male_ward',
    capacity: 3,
    is_flexible: false,
    max_age: null,
    description: 'Male Inpatient Ward 1 (Beds 1–3)',
    beds: ['Bed 1', 'Bed 2', 'Bed 3'],
  },
  {
    room_number: 'Male Ward 2',
    room_type: 'male_ward',
    capacity: 3,
    is_flexible: false,
    max_age: null,
    description: 'Male Inpatient Ward 2 (Beds 4–6)',
    beds: ['Bed 4', 'Bed 5', 'Bed 6'],
  },
  {
    room_number: 'PhilHealth Ward',
    room_type: 'philhealth_ward',
    capacity: 3,
    is_flexible: false,
    max_age: null,
    description: 'PhilHealth Ward / Overflow (Beds 1–3)',
    beds: ['Bed 1', 'Bed 2', 'Bed 3'],
  },
  {
    room_number: 'Pedia Ward',
    room_type: 'pedia_ward',
    capacity: 4,
    is_flexible: false,
    max_age: 18,
    description: 'Pediatric Ward (Ages 18 and below, Beds 1–4)',
    beds: ['Bed 1', 'Bed 2', 'Bed 3', 'Bed 4'],
  },
  {
    room_number: 'Isolation Room',
    room_type: 'isolation',
    capacity: 2,
    is_flexible: false,
    max_age: null,
    description: 'Communicable diseases (e.g. TB) and burn cases (Beds 1–2)',
    beds: ['Bed 1', 'Bed 2'],
  },
  {
    room_number: 'Mangyan Ward',
    room_type: 'mangyan_ward',
    capacity: 0,
    is_flexible: true,
    max_age: null,
    description: 'Flexible kubo-style ward without fixed bed limits',
    beds: [],
  },
];

async function addColumnIfMissing(table, column, ddl) {
  const [cols] = await sequelize.query(`SHOW COLUMNS FROM \`${table}\` LIKE '${column}'`);
  if (cols.length === 0) {
    await sequelize.query(`ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${ddl}`);
    console.log(`  + Added ${table}.${column}`);
  }
}

async function runPhase2Migration() {
  await sequelize.authenticate();
  console.log('Connected to MySQL. Running Phase 2 schema migration...');

  // 1. Update rooms columns & ENUM
  await sequelize.query("ALTER TABLE `rooms` MODIFY COLUMN `room_number` VARCHAR(50) NOT NULL");
  await sequelize.query(
    "ALTER TABLE `rooms` MODIFY COLUMN `room_type` ENUM('ward','female_ward','male_ward','philhealth_ward','pedia_ward','isolation','mangyan_ward','semi_private','private') NOT NULL DEFAULT 'ward'"
  );
  await addColumnIfMissing('rooms', 'capacity', 'INT NOT NULL DEFAULT 1');
  await addColumnIfMissing('rooms', 'is_flexible', 'TINYINT(1) NOT NULL DEFAULT 0');
  await addColumnIfMissing('rooms', 'max_age', 'INT NULL');
  await addColumnIfMissing('rooms', 'description', 'VARCHAR(255) NULL');
  await addColumnIfMissing('rooms', 'is_active', 'TINYINT(1) NOT NULL DEFAULT 1');

  // 2. Update admissions columns & ENUM
  await addColumnIfMissing('admissions', 'bed_id', 'INT NULL AFTER `room_id`');
  await sequelize.query(
    "ALTER TABLE `admissions` MODIFY COLUMN `status` ENUM('observation','admitted','pending_transfer','transferred','refused','discharged') NOT NULL DEFAULT 'admitted'"
  );
  await addColumnIfMissing(
    'admissions',
    'admission_entry_type',
    "ENUM('er_standard','direct_emergency','observation') NOT NULL DEFAULT 'er_standard'"
  );
  await addColumnIfMissing('admissions', 'watcher_count', 'INT NOT NULL DEFAULT 1');
  await addColumnIfMissing('admissions', 'oxygen_required', 'TINYINT(1) NOT NULL DEFAULT 0');
  await addColumnIfMissing('admissions', 'consent_signed', 'TINYINT(1) NOT NULL DEFAULT 1');
  await addColumnIfMissing('admissions', 'philhealth_nbb', 'TINYINT(1) NOT NULL DEFAULT 0');
  await addColumnIfMissing('admissions', 'refusal_reason', 'TEXT NULL');
  await addColumnIfMissing('admissions', 'transfer_destination', 'VARCHAR(200) NULL');
  await addColumnIfMissing('admissions', 'transfer_reason', 'TEXT NULL');
  await addColumnIfMissing('admissions', 'transfer_requested_at', 'DATETIME NULL');
  await addColumnIfMissing('admissions', 'transferred_at', 'DATETIME NULL');

  // 3. Update medication_logs, prescription_items, users
  await addColumnIfMissing('medication_logs', 'activity_type', 'VARCHAR(60) NULL');
  await addColumnIfMissing('medication_logs', 'shift', "ENUM('morning','afternoon','night') NULL");
  await addColumnIfMissing('prescription_items', 'bought_outside', 'TINYINT(1) NOT NULL DEFAULT 0');
  await addColumnIfMissing('users', 'staff_position', 'VARCHAR(60) NULL');

  // 4. Sync new tables (beds, room_transfers, external_transfers, doctor_schedules, nursing_activities)
  await sequelize.sync();
  console.log('✅ All new Phase 2 tables synced');

  // 5. Archive legacy unoccupied rooms so existing historical admissions remain intact
  const officialNames = OFFICIAL_RUR_ROOMS.map((r) => r.room_number);
  await sequelize.query(
    `UPDATE \`rooms\` SET \`is_active\` = 0 WHERE \`room_number\` NOT IN (${officialNames.map(() => '?').join(',')}) AND \`is_occupied\` = 0`,
    { replacements: officialNames }
  );

  // 6. Upsert official 8 RUR Hospital Rooms + 21 Beds
  for (const spec of OFFICIAL_RUR_ROOMS) {
    let room = await Room.findOne({ where: { room_number: spec.room_number } });
    if (!room) {
      room = await Room.create({
        room_number: spec.room_number,
        room_type: spec.room_type,
        capacity: spec.capacity,
        is_flexible: spec.is_flexible,
        max_age: spec.max_age,
        description: spec.description,
        is_occupied: false,
        price_per_day: 0.0,
        is_active: true,
      });
      console.log(`  + Created room: ${spec.room_number}`);
    } else {
      await room.update({
        room_type: spec.room_type,
        capacity: spec.capacity,
        is_flexible: spec.is_flexible,
        max_age: spec.max_age,
        description: spec.description,
        is_active: true,
      });
      console.log(`  * Updated room: ${spec.room_number}`);
    }

    for (const bedLabel of spec.beds) {
      const existingBed = await Bed.findOne({
        where: { room_id: room.id, bed_number: bedLabel },
      });
      if (!existingBed) {
        await Bed.create({
          room_id: room.id,
          bed_number: bedLabel,
          is_occupied: false,
          is_active: true,
        });
      }
    }
  }

  const activeRooms = await Room.count({ where: { is_active: true } });
  const activeBeds = await Bed.count({ where: { is_active: true } });
  console.log(`🎉 Phase 2 migration complete! Active RUR rooms: ${activeRooms}, Active beds: ${activeBeds}`);
  process.exit(0);
}

runPhase2Migration().catch((err) => {
  console.error('❌ Phase 2 migration failed:', err);
  process.exit(1);
});
