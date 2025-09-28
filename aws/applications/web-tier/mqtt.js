// AWS Web Tier - MQTT Client
const mqtt = require('mqtt');
const Light = require('./models/Light');

const url = process.env.MQTT_URL || 'mqtt://test.mosquitto.org:1883';
let reconnectAttempts = 0;
const maxReconnectAttempts = 10;
let reconnectDelay = 1000;

// Connection options with retry configuration
const options = {
  reconnectPeriod: 0,
  connectTimeout: 10 * 1000,
  keepalive: 60,
  clean: true,
  clientId: `smart-light-web-${process.env.NODE_ENV || 'prod'}-${Date.now()}`
};

let client = mqtt.connect(url, options);

client.on('connect', () => {
  console.log('[MQTT] Web tier connected to', url);
  reconnectAttempts = 0;
  reconnectDelay = 1000;
  client.subscribe('smarthome/lights/+/state', (err) => {
    if (err) {
      console.error('[MQTT] Subscription failed:', err.message);
    } else {
      console.log('[MQTT] Subscribed to smarthome/lights/+/state');
    }
  });
});

client.on('message', async (topic, payload) => {
  try {
    const parts = topic.split('/');
    const deviceId = parts[2];
    const data = JSON.parse(payload.toString());
    
    await Light.findOneAndUpdate(
      { deviceId },
      { deviceId, ...data, lastSeen: new Date() },
      { upsert: true, new: true }
    );
    
    console.log(`[MQTT] Web tier updated device ${deviceId}:`, data);
  } catch (e) {
    console.error('[MQTT] Web tier message processing error:', e.message);
  }
});

// Error handling and reconnection
client.on('error', (error) => {
  console.error('[MQTT] Web tier connection error:', error.message);
});

client.on('close', () => {
  console.log('[MQTT] Web tier connection closed');
  scheduleReconnect();
});

client.on('offline', () => {
  console.log('[MQTT] Web tier client went offline');
});

function scheduleReconnect() {
  if (reconnectAttempts >= maxReconnectAttempts) {
    console.error('[MQTT] Web tier max reconnection attempts reached. Giving up.');
    return;
  }
  
  reconnectAttempts++;
  console.log(`[MQTT] Web tier scheduling reconnection attempt ${reconnectAttempts}/${maxReconnectAttempts} in ${reconnectDelay}ms`);
  
  setTimeout(() => {
    console.log(`[MQTT] Web tier attempting to reconnect... (${reconnectAttempts}/${maxReconnectAttempts})`);
    client = mqtt.connect(url, options);
    
    // Re-attach event listeners
    attachEventListeners();
    
    // Exponential backoff with jitter
    reconnectDelay = Math.min(reconnectDelay * 2, 30000) + Math.random() * 1000;
  }, reconnectDelay);
}

function attachEventListeners() {
  client.on('connect', () => {
    console.log('[MQTT] Web tier connected successfully to', url);
    reconnectAttempts = 0;
    reconnectDelay = 1000;
    client.subscribe('smarthome/lights/+/state', (err) => {
      if (err) {
        console.error('[MQTT] Web tier subscription failed:', err.message);
      } else {
        console.log('[MQTT] Web tier subscribed to smarthome/lights/+/state');
      }
    });
  });
  
  client.on('message', async (topic, payload) => {
    try {
      const parts = topic.split('/');
      const deviceId = parts[2];
      const data = JSON.parse(payload.toString());
      
      await Light.findOneAndUpdate(
        { deviceId },
        { deviceId, ...data, lastSeen: new Date() },
        { upsert: true, new: true }
      );
      
      console.log(`[MQTT] Web tier updated device ${deviceId}:`, data);
    } catch (e) {
      console.error('[MQTT] Web tier message processing error:', e.message);
    }
  });
  
  client.on('error', (error) => {
    console.error('[MQTT] Web tier connection error:', error.message);
  });
  
  client.on('close', () => {
    console.log('[MQTT] Web tier connection closed');
    scheduleReconnect();
  });
  
  client.on('offline', () => {
    console.log('[MQTT] Web tier client went offline');
  });
}

function publishCmd(deviceId, patch) {
  const t = `smarthome/lights/${deviceId}/cmd`;
  return new Promise((resolve, reject) => {
    if (!client.connected) {
      reject(new Error('MQTT client not connected'));
      return;
    }
    
    client.publish(t, JSON.stringify(patch), { qos: 0 }, (err) => {
      if (err) {
        console.error('[MQTT] Web tier publish error:', err.message);
        reject(err);
      } else {
        console.log(`[MQTT] Web tier command sent to ${deviceId}:`, patch);
        resolve();
      }
    });
  });
}

module.exports = { publishCmd };
