// Local Development - Smart Light API Server
require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const path = require('path');

const app = express();

// Security middleware
app.use(helmet({
  contentSecurityPolicy: false, // Disable for development
  crossOriginEmbedderPolicy: false
}));

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 1000, // Limit each IP to 1000 requests per windowMs
  message: {
    success: false,
    error: 'Too many requests',
    message: 'Rate limit exceeded. Please try again later.'
  }
});
app.use('/api/', limiter);

// CORS configuration
app.use(cors({
  origin: process.env.NODE_ENV === 'production' ? false : true,
  credentials: true,
  methods: ['GET', 'POST', 'PATCH', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

// Body parsing middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Request logging middleware
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.path} - ${req.ip}`);
  next();
});

// Health check endpoint
app.get('/health', (_req, res) => {
  res.status(200).json({
    success: true,
    status: 'healthy',
    timestamp: new Date().toISOString(),
    service: 'smart-light-local-api',
    version: '1.0.0',
    environment: process.env.NODE_ENV || 'development'
  });
});

// Root endpoint
app.get('/', (_req, res) => {
  res.json({
    success: true,
    service: 'Smart Light API',
    version: '1.0.0',
    environment: process.env.NODE_ENV || 'development',
    endpoints: {
      health: '/health',
      lights: '/api/lights',
      metrics: '/api/lights/metrics',
      events: '/api/lights/events'
    },
    documentation: 'See README.md for API documentation'
  });
});

// Load models first to ensure they're available
require('./models/Light');

// API Routes
app.use('/api/lights', require('./routes/lights'));

// Serve static files from the 'web' directory
app.use('/web', express.static(path.join(__dirname, '../web')));

// 404 handler
app.use((_req, res) => {
  res.status(404).json({
    success: false,
    error: 'Not Found',
    message: 'The requested resource was not found',
    availableEndpoints: [
      'GET /',
      'GET /health',
      'GET /api/lights',
      'POST /api/lights',
      'PATCH /api/lights/:deviceId/state',
      'GET /api/lights/metrics',
      'GET /api/lights/events',
      'GET /web/control.html'
    ]
  });
});

// Global error handling middleware
app.use((error, _req, res, _next) => {
  console.error('[ERROR] Unhandled error:', error);

  // Mongoose validation error
  if (error.name === 'ValidationError') {
    const errors = Object.values(error.errors).map((err) => err.message);
    return res.status(400).json({
      success: false,
      error: 'Validation Error',
      details: errors
    });
  }

  // Mongoose duplicate key error
  if (error.code === 11000) {
    const field = Object.keys(error.keyPattern)[0];
    return res.status(400).json({
      success: false,
      error: 'Duplicate Entry',
      message: `${field} already exists`
    });
  }

  // Cast error (invalid ObjectId)
  if (error.name === 'CastError') {
    return res.status(400).json({
      success: false,
      error: 'Invalid ID Format',
      message: 'Invalid device ID format'
    });
  }

  // JWT errors
  if (error.name === 'JsonWebTokenError') {
    return res.status(401).json({
      success: false,
      error: 'Invalid Token',
      message: 'Invalid authentication token'
    });
  }

  // Default error
  res.status(500).json({
    success: false,
    error: 'Internal Server Error',
    message: process.env.NODE_ENV === 'development' ? error.message : 'Something went wrong',
    ...(process.env.NODE_ENV === 'development' && { stack: error.stack })
  });
});

// Graceful shutdown handling
process.on('SIGTERM', () => {
  console.log('[SHUTDOWN] SIGTERM received, shutting down gracefully');
  process.exit(0);
});

process.on('SIGINT', () => {
  console.log('[SHUTDOWN] SIGINT received, shutting down gracefully');
  process.exit(0);
});

// Start server
(async () => {
  try {
    // Database connection
    const uri = process.env.MONGODB_URI;
    if (!uri) {
      throw new Error('MONGODB_URI environment variable is required');
    }
    
    console.log('[STARTUP] Connecting to MongoDB...');
    await mongoose.connect(uri);
    console.log('[STARTUP] ✅ Connected to MongoDB Atlas');

    // Start event system
    console.log('[STARTUP] Event system ready');

    // Start MQTT client after a short delay to ensure models are ready
    console.log('[STARTUP] Starting MQTT client...');
    setTimeout(() => {
      require('./mqtt');
    }, 1000);

    // Start HTTP server
    const port = process.env.PORT || 3000;
    const server = app.listen(port, '0.0.0.0', () => {
      console.log(`[STARTUP] ✅ API server running on http://localhost:${port}`);
      console.log(`[STARTUP] Environment: ${process.env.NODE_ENV || 'development'}`);
      console.log(`[STARTUP] Web control panel: http://localhost:${port}/web/control.html`);
      console.log(`[STARTUP] Health check: http://localhost:${port}/health`);
      console.log(`[STARTUP] API documentation: http://localhost:${port}/`);
    });

    // Graceful shutdown for server
    process.on('SIGTERM', () => {
      console.log('[SHUTDOWN] Closing HTTP server...');
      server.close(() => {
        console.log('[SHUTDOWN] HTTP server closed');
        mongoose.connection.close();
      });
    });

  } catch (error) {
    console.error('[STARTUP] ❌ Failed to start server:', error);
    process.exit(1);
  }
})();