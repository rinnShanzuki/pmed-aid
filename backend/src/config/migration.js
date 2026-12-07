require('dotenv').config();
const { sequelize, User, Room, Bed } = require('../models');

async function migrate() {
  console.log('🔄 Starting Sequelize migration...');

  // Sync all models: creates tables if they don't exist, alters if they do
  await sequelize.sync({ alter: true });
  console.log('✅ All tables synced');

  // Seed default admin user if none exists
  const existing = await User.findOne({ where: { email: 'admin@pmed-aid.com' } });
  if (!existing) {
    await User.create({
      email: 'admin@pmed-aid.com',
      password: 'admin123',
      first_name: 'System',
      last_name: 'Administrator',
      role: 'admin',
    });
    console.log('  ✅ Default admin seeded → admin@pmed-aid.com / admin123');
  } else {
    console.log('  ℹ️  Admin user already exists, skipping seed');
  }

  // Seed RUR Hospital rooms and beds if none exist
  const roomCount = await Room.count();
  if (roomCount === 0) {
    const specs = [
      { room_number: 'Female Ward 1', room_type: 'female_ward', capacity: 3, is_flexible: false, beds: ['Bed 1', 'Bed 2', 'Bed 3'] },
      { room_number: 'Female Ward 2', room_type: 'female_ward', capacity: 3, is_flexible: false, beds: ['Bed 4', 'Bed 5', 'Bed 6'] },
      { room_number: 'Male Ward 1', room_type: 'male_ward', capacity: 3, is_flexible: false, beds: ['Bed 1', 'Bed 2', 'Bed 3'] },
      { room_number: 'Male Ward 2', room_type: 'male_ward', capacity: 3, is_flexible: false, beds: ['Bed 4', 'Bed 5', 'Bed 6'] },
      { room_number: 'PhilHealth Ward', room_type: 'philhealth_ward', capacity: 3, is_flexible: false, beds: ['Bed 1', 'Bed 2', 'Bed 3'] },
      { room_number: 'Pedia Ward', room_type: 'pedia_ward', capacity: 4, max_age: 18, is_flexible: false, beds: ['Bed 1', 'Bed 2', 'Bed 3', 'Bed 4'] },
      { room_number: 'Isolation Room', room_type: 'isolation', capacity: 2, is_flexible: false, beds: ['Bed 1', 'Bed 2'] },
      { room_number: 'Mangyan Ward', room_type: 'mangyan_ward', capacity: 0, is_flexible: true, beds: [] },
    ];
    for (const { beds, ...roomData } of specs) {
      const r = await Room.create(roomData);
      if (beds.length) {
        await Bed.bulkCreate(beds.map(b => ({ room_id: r.id, bed_number: b })));
      }
    }
    console.log('  ✅ RUR Hospital rooms and beds seeded');
  } else {
    console.log('  ℹ️  Rooms already exist, skipping seed');
  }

  console.log('\n🎉 Migration complete!');
  process.exit(0);
}

migrate().catch((err) => {
  console.error('❌ Migration failed:', err.message);
  console.error(err);
  process.exit(1);
});
