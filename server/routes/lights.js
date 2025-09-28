// Local Development - Lights API Routes
const router = require('express').Router();
const Light = require('../models/Light');
const { publishCmd } = require('../mqtt');

// Middleware for API Key authentication (simplified for local demo)
function authenticateApiKey(req, res, next) {
  const apiKey = req.headers['x-api-key'];
  if (process.env.NODE_ENV === 'development' || apiKey === 'YOUR_SECURE_API_KEY') {
    next();
  } else {
    res.status(401).json({ 
      success: false,
      error: 'Unauthorized', 
      message: 'Invalid API Key' 
    });
  }
}

// Apply authentication to all routes in this router
// router.use(authenticateApiKey); // Uncomment to enable API Key auth

// GET /api/lights - List all devices
router.get('/', async (_req, res) => {
  try {
    const lights = await Light.find({ isActive: true }).lean();
    res.json({
      success: true,
      count: lights.length,
      data: lights,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    console.error('[API] Error fetching lights:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch lights',
      message: error.message
    });
  }
});

// POST /api/lights - Register a new device
router.post('/', async (req, res) => {
  try {
    const { deviceId, name, room } = req.body;
    
    // Basic validation
    if (!deviceId || !name || !room) {
      return res.status(400).json({
        success: false,
        error: 'Validation Error',
        message: 'deviceId, name, and room are required'
      });
    }

    const light = await Light.findOneAndUpdate(
      { deviceId },
      { 
        deviceId, 
        name, 
        room, 
        lastSeen: new Date(),
        isActive: true
      },
      { upsert: true, new: true, runValidators: true }
    );

    res.status(201).json({
      success: true,
      data: light,
      message: 'Device registered successfully',
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    console.error('[API] Error registering device:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to register device',
      message: error.message
    });
  }
});

// PATCH /api/lights/:deviceId/state - Update device state
router.patch('/:deviceId/state', async (req, res) => {
  try {
    const { deviceId } = req.params;
    const updateData = {};
    
    // Extract valid fields
    ['on', 'brightness', 'colorTemp'].forEach(field => {
      if (req.body[field] !== undefined) {
        updateData[field] = req.body[field];
      }
    });

    if (Object.keys(updateData).length === 0) {
      return res.status(400).json({
        success: false,
        error: 'Validation Error',
        message: 'At least one field (on, brightness, colorTemp) must be provided'
      });
    }

    const device = await Light.findOneAndUpdate(
      { deviceId },
      updateData,
      { new: true, runValidators: true }
    );

    if (!device) {
      return res.status(404).json({
        success: false,
        error: 'Device not found',
        message: `Device with ID ${deviceId} not found`
      });
    }

    // Send MQTT command to device
    try {
      await publishCmd(deviceId, updateData);
      console.log(`[API] Command sent to device ${deviceId}:`, updateData);
    } catch (mqttError) {
      console.error(`[API] MQTT command failed for device ${deviceId}:`, mqttError.message);
      // Don't fail the request if MQTT fails
    }

    res.json({
      success: true,
      data: device,
      message: 'Device state updated successfully',
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    console.error('[API] Error updating device state:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to update device state',
      message: error.message
    });
  }
});

// GET /api/lights/metrics - System metrics
router.get('/metrics', async (_req, res) => {
  try {
    // Check if Light model is properly initialized
    if (typeof Light.countDocuments !== 'function') {
      console.error('[API] Light model not properly initialized');
      return res.status(500).json({
        success: false,
        error: 'Database model not ready',
        message: 'Light model not properly initialized'
      });
    }

    const now = new Date();
    const oneMinuteAgo = new Date(now.getTime() - 60 * 1000);
    const fiveMinutesAgo = new Date(now.getTime() - 5 * 60 * 1000);
    const fifteenMinutesAgo = new Date(now.getTime() - 15 * 60 * 1000);

    // Simplified metrics to avoid aggregation issues
    const totalDevices = await Light.countDocuments({ isActive: true });
    const activeDevices = await Light.countDocuments({ on: true, isActive: true });
    const recentDevices = await Light.countDocuments({ lastSeen: { $gte: oneMinuteAgo }, isActive: true });

    const metrics = {
      timestamp: now.toISOString(),
      devices: {
        total: totalDevices,
        active: activeDevices,
        recent: recentDevices,
        inactive: totalDevices - recentDevices
      },
      health: {
        status: recentDevices > 0 ? 'healthy' : 'warning',
        message: recentDevices > 0 
          ? `${recentDevices}/${totalDevices} devices active`
          : 'No recent device activity'
      },
      environment: process.env.NODE_ENV || 'development'
    };

    res.json({
      success: true,
      data: metrics,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    console.error('[API] Error fetching metrics:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch metrics',
      message: error.message
    });
  }
});

// GET /api/lights/:deviceId - Get specific device
router.get('/:deviceId', async (req, res) => {
  try {
    const { deviceId } = req.params;
    const device = await Light.findOne({ deviceId, isActive: true });

    if (!device) {
      return res.status(404).json({
        success: false,
        error: 'Device not found',
        message: `Device with ID ${deviceId} not found`
      });
    }

    res.json({
      success: true,
      data: device,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    console.error('[API] Error fetching device:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch device',
      message: error.message
    });
  }
});

module.exports = router;