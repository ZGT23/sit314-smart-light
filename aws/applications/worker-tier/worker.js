// AWS Elastic Beanstalk Worker Tier - Event Processing Service
require('dotenv').config();
const AWS = require('aws-sdk');
const mongoose = require('mongoose');

// AWS Configuration
AWS.config.update({ region: process.env.AWS_REGION || 'us-east-1' });
const sqs = new AWS.SQS();
const cloudwatch = new AWS.CloudWatch();

// Database connection
const connectDB = async () => {
  try {
    const uri = process.env.MONGODB_URI;
    if (!uri) {
      throw new Error('MONGODB_URI environment variable is required');
    }
    await mongoose.connect(uri);
    console.log('[WORKER] Connected to MongoDB Atlas');
  } catch (error) {
    console.error('[WORKER] Database connection failed:', error);
    process.exit(1);
  }
};

// Event processing functions
const processDeviceRegistered = async (data) => {
  try {
    console.log('[WORKER] Processing device registration:', data);
    
    // Send custom metric to CloudWatch
    await cloudwatch.putMetricData({
      Namespace: 'SmartLight/Devices',
      MetricData: [
        {
          MetricName: 'DeviceRegistered',
          Value: 1,
          Unit: 'Count',
          Timestamp: new Date()
        }
      ]
    }).promise();
    
    console.log('[WORKER] Device registration event processed successfully');
  } catch (error) {
    console.error('[WORKER] Error processing device registration:', error);
    throw error;
  }
};

const processDeviceStateChanged = async (data) => {
  try {
    console.log('[WORKER] Processing device state change:', data);
    
    // Calculate state change metrics
    const stateChangeMetrics = {
      DeviceStateChanged: 1,
      DeviceOn: data.newState.on ? 1 : 0,
      BrightnessLevel: data.newState.brightness || 0,
      ColorTempLevel: data.newState.colorTemp || 4000
    };
    
    // Send metrics to CloudWatch
    const metricData = Object.entries(stateChangeMetrics).map(([metricName, value]) => ({
      MetricName: metricName,
      Value: value,
      Unit: metricName.includes('Level') ? 'None' : 'Count',
      Timestamp: new Date(),
      Dimensions: [
        {
          Name: 'DeviceId',
          Value: data.deviceId
        },
        {
          Name: 'Environment',
          Value: process.env.NODE_ENV || 'production'
        }
      ]
    }));
    
    await cloudwatch.putMetricData({
      Namespace: 'SmartLight/Events',
      MetricData: metricData
    }).promise();
    
    // Check for alerts
    await checkAlerts(data);
    
    console.log('[WORKER] Device state change event processed successfully');
  } catch (error) {
    console.error('[WORKER] Error processing device state change:', error);
    throw error;
  }
};

const checkAlerts = async (data) => {
  try {
    // Alert: Device offline for too long
    if (data.deviceId) {
      const Light = require('./models/Light');
      const device = await Light.findOne({ deviceId: data.deviceId });
      
      if (device && device.needsAttention && device.needsAttention()) {
        console.log(`[WORKER] ALERT: Device ${data.deviceId} needs attention`);
        
        // Send alert metric
        await cloudwatch.putMetricData({
          Namespace: 'SmartLight/Alerts',
          MetricData: [
            {
              MetricName: 'DeviceNeedsAttention',
              Value: 1,
              Unit: 'Count',
              Timestamp: new Date(),
              Dimensions: [
                {
                  Name: 'DeviceId',
                  Value: data.deviceId
                },
                {
                  Name: 'AlertType',
                  Value: 'DeviceOffline'
                }
              ]
            }
          ]
        }).promise();
      }
    }
  } catch (error) {
    console.error('[WORKER] Error checking alerts:', error);
  }
};

// SQS message processing
const processMessage = async (message) => {
  try {
    const event = JSON.parse(message.Body);
    console.log('[WORKER] Processing event:', event.eventType);
    
    switch (event.eventType) {
      case 'device_registered':
        await processDeviceRegistered(event.data);
        break;
      case 'device_state_changed':
        await processDeviceStateChanged(event.data);
        break;
      default:
        console.log('[WORKER] Unknown event type:', event.eventType);
    }
    
    // Delete message from queue after successful processing
    await sqs.deleteMessage({
      QueueUrl: process.env.SQS_QUEUE_URL,
      ReceiptHandle: message.ReceiptHandle
    }).promise();
    
    console.log('[WORKER] Message processed and deleted from queue');
  } catch (error) {
    console.error('[WORKER] Error processing message:', error);
    // Message will remain in queue for retry
  }
};

// Poll SQS for messages
const pollSQS = async () => {
  try {
    const params = {
      QueueUrl: process.env.SQS_QUEUE_URL,
      MaxNumberOfMessages: 10,
      WaitTimeSeconds: 20,
      VisibilityTimeoutSeconds: 300
    };
    
    const result = await sqs.receiveMessage(params).promise();
    
    if (result.Messages && result.Messages.length > 0) {
      console.log(`[WORKER] Received ${result.Messages.length} messages from SQS`);
      
      // Process messages in parallel
      await Promise.all(
        result.Messages.map(message => processMessage(message))
      );
    }
  } catch (error) {
    console.error('[WORKER] Error polling SQS:', error);
  }
};

// Health check endpoint
const startHealthCheck = () => {
  const express = require('express');
  const app = express();
  
  app.get('/health', (_req, res) => {
    res.status(200).json({
      status: 'healthy',
      timestamp: new Date().toISOString(),
      service: 'smart-light-worker-tier'
    });
  });
  
  const port = process.env.PORT || 3001;
  app.listen(port, '0.0.0.0', () => {
    console.log(`[WORKER] Health check server running on port ${port}`);
  });
};

// Main worker loop
const startWorker = async () => {
  try {
    await connectDB();
    startHealthCheck();
    
    console.log('[WORKER] Worker tier started successfully');
    console.log(`[WORKER] AWS Region: ${process.env.AWS_REGION || 'us-east-1'}`);
    console.log(`[WORKER] SQS Queue: ${process.env.SQS_QUEUE_URL}`);
    
    // Start polling SQS
    setInterval(pollSQS, 5000); // Poll every 5 seconds
    
    // Initial poll
    await pollSQS();
    
  } catch (error) {
    console.error('[WORKER] Failed to start worker:', error);
    process.exit(1);
  }
};

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('[WORKER] Received SIGTERM, shutting down gracefully');
  mongoose.connection.close();
  process.exit(0);
});

process.on('SIGINT', () => {
  console.log('[WORKER] Received SIGINT, shutting down gracefully');
  mongoose.connection.close();
  process.exit(0);
});

// Start the worker
startWorker();
