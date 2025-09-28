// Local Development - Seed data script
require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const mongoose = require('mongoose');

const sampleLights = [
  { deviceId: 'light-001', name: 'Living Room Main Light', room: 'Living Room', on: false, brightness: 0, colorTemp: 4000 },
  { deviceId: 'light-002', name: 'Living Room Ambient Light', room: 'Living Room', on: true, brightness: 50, colorTemp: 3000 },
  { deviceId: 'light-003', name: 'Bedroom Main Light', room: 'Bedroom', on: false, brightness: 0, colorTemp: 4000 },
  { deviceId: 'light-004', name: 'Bedroom Night Light', room: 'Bedroom', on: true, brightness: 20, colorTemp: 2700 },
  { deviceId: 'light-005', name: 'Kitchen Light', room: 'Kitchen', on: true, brightness: 80, colorTemp: 5000 },
  { deviceId: 'light-006', name: 'Bathroom Light', room: 'Bathroom', on: false, brightness: 0, colorTemp: 4000 },
  { deviceId: 'light-007', name: 'Study Desk Lamp', room: 'Study', on: true, brightness: 60, colorTemp: 4000 },
  { deviceId: 'light-008', name: 'Entrance Light', room: 'Entrance', on: false, brightness: 0, colorTemp: 4000 },
  { deviceId: 'light-009', name: 'Balcony Light', room: 'Balcony', on: true, brightness: 30, colorTemp: 3500 },
  { deviceId: 'light-010', name: 'Storage Room Light', room: 'Storage', on: false, brightness: 0, colorTemp: 4000 }
];

async function seed() {
  try {
    console.log('[SEED] Starting seed process...');
    
    const uri = process.env.MONGODB_URI;
    if (!uri) {
      throw new Error('MONGODB_URI environment variable not found. Please check your .env file.');
    }
    
    await mongoose.connect(uri);
    console.log('[SEED] ✅ Connected to MongoDB');

    // Define schema directly in seed file
    const LightSchema = new mongoose.Schema({
      deviceId: { type: String, required: true, unique: true },
      room: { type: String, required: true },
      name: { type: String, required: true },
      on: { type: Boolean, default: false },
      brightness: { type: Number, min: 0, max: 100, default: 0 },
      colorTemp: { type: Number, min: 2700, max: 6500, default: 4000 },
      lastSeen: { type: Date, default: Date.now },
      environment: { type: String, default: 'local' },
      isActive: { type: Boolean, default: true }
    });

    const Light = mongoose.model('Light', LightSchema);

    // Check existing data
    const existingCount = await Light.countDocuments();
    console.log(`[SEED] Found ${existingCount} existing lights`);

    // Handle command line arguments
    const shouldClear = process.argv.includes('--clear');
    const shouldUpdate = process.argv.includes('--update');

    if (shouldClear && existingCount > 0) {
      await Light.deleteMany({});
      console.log('[SEED] ✅ Cleared existing lights');
      
      // Insert seed data after clearing
      const lights = await Light.insertMany(sampleLights);
      console.log(`[SEED] ✅ Inserted ${lights.length} lights`);
      
    } else if (shouldUpdate && existingCount > 0) {
      console.log('[SEED] Updating existing lights...');
      let updatedCount = 0;
      
      for (const lightData of sampleLights) {
        const result = await Light.findOneAndUpdate(
          { deviceId: lightData.deviceId },
          { ...lightData, lastSeen: new Date() },
          { upsert: true, new: true }
        );
        if (result) updatedCount++;
      }
      console.log(`[SEED] ✅ Updated ${updatedCount} lights`);
      
    } else if (existingCount === 0) {
      // Insert seed data if no existing data
      const lights = await Light.insertMany(sampleLights);
      console.log(`[SEED] ✅ Inserted ${lights.length} lights`);
      
    } else {
      console.log('[SEED] Lights already exist. Use --clear to clear all data or --update to update existing data.');
      console.log('[SEED] Available options:');
      console.log('  --clear    Clear all existing data and insert new');
      console.log('  --update   Update existing data with new values');
      console.log('  --help     Show help message');
    }

    // Display current data summary
    const total = await Light.countDocuments();
    const active = await Light.countDocuments({ on: true });
    console.log(`[SEED] Current summary: ${total} total devices, ${active} active devices`);

    // Display all devices
    const allLights = await Light.find({}).sort({ deviceId: 1 });
    console.log('[SEED] Current device list:');
    allLights.forEach((light) => {
      console.log(`  - ${light.deviceId}: ${light.name} (${light.room}) - ${light.on ? 'ON' : 'OFF'} (${light.brightness}%)`);
    });

    process.exit(0);
  } catch (error) {
    console.error('[SEED] ❌ Error:', error);
    process.exit(1);
  }
}

// Handle help
if (process.argv.includes('--help')) {
  console.log('Usage: node seed.js [options]');
  console.log('Options:');
  console.log('  --clear    Clear all existing data and insert new');
  console.log('  --update   Update existing data with new values');
  console.log('  --help     Show this help message');
  console.log('');
  console.log('Examples:');
  console.log('  node seed.js          # Show current data (default)');
  console.log('  node seed.js --clear  # Clear and insert new data');
  console.log('  node seed.js --update # Update existing data');
  process.exit(0);
}

seed();