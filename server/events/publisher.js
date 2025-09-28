// Event Publisher - Publishes events to the local event bus
const eventBus = require('./eventBus');

class EventPublisher {
  constructor() {
    this.eventBus = eventBus;
  }

  // Publish device registration event
  async publishDeviceRegistered(deviceId, name, room) {
    return this.eventBus.publish('device_registered', {
      deviceId,
      name,
      room,
      timestamp: new Date().toISOString()
    }, {
      source: 'api',
      action: 'device_registration'
    });
  }

  // Publish device state change event
  async publishDeviceStateChanged(deviceId, changes, newState) {
    return this.eventBus.publish('device_state_changed', {
      deviceId,
      changes,
      newState,
      timestamp: new Date().toISOString()
    }, {
      source: 'api',
      action: 'state_change'
    });
  }

  // Publish device online/offline event
  async publishDeviceStatusChanged(deviceId, status, lastSeen) {
    return this.eventBus.publish('device_status_changed', {
      deviceId,
      status, // 'online' or 'offline'
      lastSeen,
      timestamp: new Date().toISOString()
    }, {
      source: 'mqtt',
      action: 'status_change'
    });
  }

  // Publish system metrics event
  async publishSystemMetrics(metrics) {
    return this.eventBus.publish('system_metrics', {
      ...metrics,
      timestamp: new Date().toISOString()
    }, {
      source: 'system',
      action: 'metrics_update'
    });
  }

  // Publish error event
  async publishError(error, context) {
    return this.eventBus.publish('system_error', {
      error: {
        message: error.message,
        stack: error.stack,
        name: error.name
      },
      context,
      timestamp: new Date().toISOString()
    }, {
      source: 'system',
      action: 'error_occurred'
    });
  }

  // Publish load test event
  async publishLoadTestResult(testType, results) {
    return this.eventBus.publish('load_test_result', {
      testType,
      results,
      timestamp: new Date().toISOString()
    }, {
      source: 'loadtest',
      action: 'test_completed'
    });
  }

  // Get event bus statistics
  getStats() {
    return this.eventBus.getStats();
  }

  // Get event history
  getEventHistory(filter = {}) {
    return this.eventBus.getHistory(filter);
  }
}

// Create singleton instance
const eventPublisher = new EventPublisher();

module.exports = eventPublisher;
