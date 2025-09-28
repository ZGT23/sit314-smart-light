// AWS Web Tier - Light Model
const mongoose = require('mongoose');

const LightSchema = new mongoose.Schema({
  deviceId: { type: String, required: true, unique: true, index: true },
  room: String,
  name: String,
  on: { type: Boolean, default: false },
  brightness: { type: Number, min: 0, max: 100, default: 0 },
  colorTemp: { type: Number, min: 2700, max: 6500, default: 4000 },
  lastSeen: { type: Date, default: Date.now },
  // AWS specific fields
  awsRegion: { type: String, default: process.env.AWS_REGION || 'us-east-1' },
  environment: { type: String, default: process.env.NODE_ENV || 'production' }
}, { 
  timestamps: true,
  // Add indexes for better performance in AWS
  indexes: [
    { lastSeen: 1 },
    { room: 1 },
    { on: 1 }
  ]
});

// Add virtual for device health status
LightSchema.virtual('isHealthy').get(function() {
  const now = new Date();
  const fiveMinutesAgo = new Date(now.getTime() - 5 * 60 * 1000);
  return this.lastSeen > fiveMinutesAgo;
});

// Add method to check if device needs attention
LightSchema.methods.needsAttention = function() {
  const now = new Date();
  const fifteenMinutesAgo = new Date(now.getTime() - 15 * 60 * 1000);
  return this.lastSeen < fifteenMinutesAgo;
};

// Add static method for health check
LightSchema.statics.getHealthSummary = async function() {
  const now = new Date();
  const fiveMinutesAgo = new Date(now.getTime() - 5 * 60 * 1000);
  const fifteenMinutesAgo = new Date(now.getTime() - 15 * 60 * 1000);
  
  const [total, healthy, warning, offline] = await Promise.all([
    this.countDocuments(),
    this.countDocuments({ lastSeen: { $gte: fiveMinutesAgo } }),
    this.countDocuments({ 
      lastSeen: { $gte: fifteenMinutesAgo, $lt: fiveMinutesAgo } 
    }),
    this.countDocuments({ lastSeen: { $lt: fifteenMinutesAgo } })
  ]);
  
  return {
    total,
    healthy,
    warning,
    offline,
    healthPercentage: total > 0 ? Math.round((healthy / total) * 100) : 0
  };
};

module.exports = mongoose.model('Light', LightSchema);
