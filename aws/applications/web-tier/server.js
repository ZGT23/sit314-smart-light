// AWS Elastic Beanstalk Web Tier - Smart Light API (Simplified)
require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');

const app = express();

// Middleware
app.use(cors());
app.use(express.json());

// Health check endpoint for ALB
app.get('/health', (_req, res) => {
  res.status(200).json({ 
    status: 'healthy', 
    timestamp: new Date().toISOString(),
    service: 'smart-light-web-tier'
  });
});

// API Routes
app.get('/', (_req, res) => res.json({ 
  service: 'Smart Light API', 
  version: '1.0.0',
  environment: process.env.NODE_ENV || 'production'
}));

app.use('/api/lights', require('./routes/lights'));

// Global error handling middleware
app.use((error, _req, res, _next) => {
  console.error('[ERROR] Unhandled error:', error);
  
  if (error.name === 'ValidationError') {
    const errors = Object.values(error.errors).map(err => err.message);
    return res.status(400).json({ 
      error: 'Validation Error', 
      details: errors 
    });
  }
  
  if (error.code === 11000) {
    const field = Object.keys(error.keyPattern)[0];
    return res.status(400).json({ 
      error: 'Duplicate Entry', 
      message: `${field} already exists` 
    });
  }
  
  if (error.name === 'CastError') {
    return res.status(400).json({ 
      error: 'Invalid ID Format' 
    });
  }
  
  res.status(500).json({
    error: 'Internal Server Error',
    message: process.env.NODE_ENV === 'development' ? error.message : 'Something went wrong'
  });
});

// 404 handler
app.use((_req, res) => res.status(404).json({ error: 'Not found' }));

// Start server
(async () => {
  try {
    const uri = process.env.MONGODB_URI;
    if (!uri) {
      throw new Error('MONGODB_URI environment variable is required');
    }
    
    await mongoose.connect(uri);
    console.log('[DB] Connected to MongoDB Atlas');
    
    // Start MQTT client
    require('./mqtt');
    
    const port = process.env.PORT || 3000;
    app.listen(port, '0.0.0.0', () => {
      console.log(`[API] Web tier running on port ${port}`);
      console.log(`[API] Environment: ${process.env.NODE_ENV || 'production'}`);
    });
  } catch (error) {
    console.error('[STARTUP] Failed to start server:', error);
    process.exit(1);
  }
})();
