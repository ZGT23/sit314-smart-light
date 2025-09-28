// Local MQTT Client - Simplified version
require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const mqtt = require('mqtt');
const Light = require('./models/Light');

const url = process.env.MQTT_URL || 'mqtt://test.mosquitto.org:1883';
let reconnectAttempts = 0;
const maxReconnectAttempts = 10;
let reconnectDelay = 1000;

// Connection options with retry configuration
const options = {
  reconnectPeriod: 0, // We'll handle reconnection manually
  connectTimeout: 10 * 1000,
  keepalive: 60,
  clean: true,
  clientId: `smart-light-local-${process.env.NODE_ENV || 'dev'}-${Date.now()}`
};

let client = mqtt.connect(url, options);

// Connection event handlers
client.on('connect', () => {
  console.log('[MQTT] Connected to', url);
  reconnectAttempts = 0;
  reconnectDelay = 1000;
  
  // Subscribe to device state updates
  client.subscribe('smarthome/lights/+/state', (err) => {
    if (err) {
      console.error('[MQTT] Subscription failed:', err.message);
    } else {
      console.log('[MQTT] Subscribed to smarthome/lights/+/state');
    }
  });

  // Subscribe to device commands (for debugging)
  client.subscribe('smarthome/lights/+/cmd', (err) => {
    if (err) {
      console.error('[MQTT] Command subscription failed:', err.message);
    } else {
      console.log('[MQTT] Subscribed to smarthome/lights/+/cmd');
    }
  });
});

// Message handling
client.on('message', async (topic, payload) => {
  try {
    const parts = topic.split('/');
    const deviceId = parts[2];
    const messageType = parts[3]; // 'state' or 'cmd'
    const data = JSON.parse(payload.toString());

    if (messageType === 'state') {
      // Check if Light model is properly initialized
      if (typeof Light.findOneAndUpdate !== 'function') {
        console.error('[MQTT] Light model not properly initialized, skipping message processing');
        return;
      }

      // Update device state in database
      const updateData = {
        deviceId,
        ...data,
        lastSeen: new Date()
      };

      const doc = await Light.findOneAndUpdate(
        { deviceId },
        updateData,
        { upsert: true, new: true }
      );

      console.log(`[MQTT] Updated device ${deviceId}:`, data);
    } else if (messageType === 'cmd') {
      console.log(`[MQTT] Command received for ${deviceId}:`, data);
    }
  } catch (error) {
    console.error('[MQTT] Message processing error:', error.message);
    // Simplified error handling - just log the error
  }
});

// Error handling and reconnection
client.on('error', (error) => {
  console.error('[MQTT] Connection error:', error.message);
});

client.on('close', () => {
  console.log('[MQTT] Connection closed');
  scheduleReconnect();
});

client.on('offline', () => {
  console.log('[MQTT] Client went offline');
});

// Reconnection logic with exponential backoff
function scheduleReconnect() {
  if (reconnectAttempts >= maxReconnectAttempts) {
    console.error('[MQTT] Max reconnection attempts reached. Giving up.');
    return;
  }

  reconnectAttempts++;
  console.log(`[MQTT] Scheduling reconnection attempt ${reconnectAttempts}/${maxReconnectAttempts} in ${reconnectDelay}ms`);

  setTimeout(() => {
    console.log(`[MQTT] Attempting to reconnect... (${reconnectAttempts}/${maxReconnectAttempts})`);
    client.reconnect();
    
    // Exponential backoff with jitter
    reconnectDelay = Math.min(reconnectDelay * 2, 30000) + Math.random() * 1000;
  }, reconnectDelay);
}

// Function to publish commands to devices
function publishCmd(deviceId, patch) {
  const topic = `smarthome/lights/${deviceId}/cmd`;
  return new Promise((resolve, reject) => {
    if (!client.connected) {
      reject(new Error('MQTT client not connected'));
      return;
    }

    client.publish(topic, JSON.stringify(patch), { qos: 0 }, (err) => {
      if (err) {
        console.error('[MQTT] Publish error:', err.message);
        reject(err);
      } else {
        console.log(`[MQTT] Command sent to ${deviceId}:`, patch);
        resolve();
      }
    });
  });
}

// Health check function
function getConnectionStatus() {
  return {
    connected: client.connected,
    url,
    reconnectAttempts,
    maxReconnectAttempts
  };
}

module.exports = { publishCmd, getConnectionStatus };
