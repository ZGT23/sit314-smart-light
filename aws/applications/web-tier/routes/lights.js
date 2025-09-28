// AWS Web Tier - Lights API Routes
const router = require('express').Router();
const Light = require('../models/Light');
const { publishCmd } = require('../mqtt');

// 列出所有设备
router.get('/', async (_req, res) => {
  try {
    const list = await Light.find().lean();
    res.json(list);
  } catch (error) {
    console.error('[API] Error fetching lights:', error);
    res.status(500).json({ error: 'Failed to fetch lights' });
  }
});

// 注册/发现设备
router.post('/', async (req, res) => {
  try {
    const { deviceId, name, room } = req.body;
    const doc = await Light.findOneAndUpdate(
      { deviceId }, 
      { deviceId, name, room }, 
      { upsert: true, new: true }
    );
    
    // Publish device registration event
    if (req.app.locals.publishEvent) {
      await req.app.locals.publishEvent('device_registered', {
        deviceId,
        name,
        room,
        timestamp: new Date().toISOString()
      });
    }
    
    res.status(201).json(doc);
  } catch (error) {
    console.error('[API] Error registering device:', error);
    res.status(500).json({ error: 'Failed to register device' });
  }
});

// 修改设备状态并下发MQTT指令
router.patch('/:deviceId/state', async (req, res) => {
  try {
    const { deviceId } = req.params;
    const patch = {};
    ['on', 'brightness', 'colorTemp'].forEach((k) => {
      if (k in req.body) patch[k] = req.body[k];
    });
    
    const doc = await Light.findOneAndUpdate({ deviceId }, patch, { new: true });
    if (!doc) {
      return res.status(404).json({ error: 'Device not found' });
    }
    
    // Send MQTT command
    await publishCmd(deviceId, patch);
    
    // Publish state change event
    if (req.app.locals.publishEvent) {
      await req.app.locals.publishEvent('device_state_changed', {
        deviceId,
        changes: patch,
        newState: doc,
        timestamp: new Date().toISOString()
      });
    }
    
    res.json(doc);
  } catch (error) {
    console.error('[API] Error updating device state:', error);
    res.status(500).json({ error: 'Failed to update device state' });
  }
});

// 系统指标端点
router.get('/metrics', async (_req, res) => {
  try {
    const now = new Date();
    const sixtySecondsAgo = new Date(now.getTime() - 60 * 1000);
    
    const totalDevices = await Light.countDocuments();
    const recentReports = await Light.countDocuments({
      lastSeen: { $gte: sixtySecondsAgo }
    });
    
    const lastSeenStats = await Light.aggregate([
      {
        $group: {
          _id: {
            $switch: {
              branches: [
                {
                  case: { $gte: ['$lastSeen', new Date(now.getTime() - 60 * 1000)] },
                  then: 'recent'
                },
                {
                  case: { $gte: ['$lastSeen', new Date(now.getTime() - 5 * 60 * 1000)] },
                  then: '5min'
                },
                {
                  case: { $gte: ['$lastSeen', new Date(now.getTime() - 15 * 60 * 1000)] },
                  then: '15min'
                },
                {
                  case: { $gte: ['$lastSeen', new Date(now.getTime() - 60 * 60 * 1000)] },
                  then: '1hour'
                }
              ],
              default: 'offline'
            }
          },
          count: { $sum: 1 }
        }
      }
    ]);
    
    const metrics = {
      timestamp: now.toISOString(),
      totalDevices,
      recentReports,
      lastSeenDistribution: lastSeenStats.reduce((acc, stat) => {
        acc[stat._id] = stat.count;
        return acc;
      }, {}),
      health: {
        status: recentReports > 0 ? 'healthy' : 'warning',
        message: recentReports > 0 
          ? `${recentReports}/${totalDevices} devices active` 
          : 'No recent device activity'
      },
      aws: {
        region: process.env.AWS_REGION || 'us-east-1',
        environment: process.env.NODE_ENV || 'production'
      }
    };
    
    res.json(metrics);
  } catch (error) {
    console.error('[API] Error fetching metrics:', error);
    res.status(500).json({ error: 'Failed to fetch metrics' });
  }
});

module.exports = router;
