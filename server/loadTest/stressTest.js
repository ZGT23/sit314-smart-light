// Load Test Script - Simulates high concurrent load for auto-scaling demonstration
const http = require('http');
const { performance } = require('perf_hooks');

class LoadTester {
  constructor(baseUrl = 'http://localhost:3000', options = {}) {
    this.baseUrl = baseUrl;
    this.options = {
      concurrentUsers: options.concurrentUsers || 50,
      duration: options.duration || 30000, // 30 seconds
      rampUpTime: options.rampUpTime || 5000, // 5 seconds
      ...options
    };
    this.results = {
      totalRequests: 0,
      successfulRequests: 0,
      failedRequests: 0,
      responseTimes: [],
      errors: [],
      startTime: null,
      endTime: null
    };
  }

  async makeRequest(path, method = 'GET', data = null) {
    const startTime = performance.now();
    
    return new Promise((resolve) => {
      const url = new URL(path, this.baseUrl);
      const options = {
        hostname: url.hostname,
        port: url.port || 80,
        path: url.pathname + url.search,
        method,
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'LoadTest/1.0'
        }
      };

      if (data) {
        const jsonData = JSON.stringify(data);
        options.headers['Content-Length'] = Buffer.byteLength(jsonData);
      }

      const req = http.request(options, (res) => {
        let responseData = '';
        
        res.on('data', (chunk) => {
          responseData += chunk;
        });
        
        res.on('end', () => {
          const endTime = performance.now();
          const responseTime = endTime - startTime;
          
          this.results.responseTimes.push(responseTime);
          this.results.totalRequests++;
          
          if (res.statusCode >= 200 && res.statusCode < 300) {
            this.results.successfulRequests++;
          } else {
            this.results.failedRequests++;
            this.results.errors.push({
              statusCode: res.statusCode,
              path,
              response: responseData.substring(0, 200)
            });
          }
          
          resolve({
            statusCode: res.statusCode,
            responseTime,
            success: res.statusCode >= 200 && res.statusCode < 300
          });
        });
      });

      req.on('error', (error) => {
        const endTime = performance.now();
        const responseTime = endTime - startTime;
        
        this.results.responseTimes.push(responseTime);
        this.results.totalRequests++;
        this.results.failedRequests++;
        this.results.errors.push({
          error: error.message,
          path,
          responseTime
        });
        
        resolve({
          statusCode: 0,
          responseTime,
          success: false,
          error: error.message
        });
      });

      req.setTimeout(10000, () => {
        req.destroy();
        resolve({
          statusCode: 0,
          responseTime: 10000,
          success: false,
          error: 'Timeout'
        });
      });

      if (data) {
        req.write(JSON.stringify(data));
      }
      
      req.end();
    });
  }

  async runLoadTest() {
    console.log(`[LOADTEST] Starting load test...`);
    console.log(`[LOADTEST] Base URL: ${this.baseUrl}`);
    console.log(`[LOADTEST] Concurrent users: ${this.options.concurrentUsers}`);
    console.log(`[LOADTEST] Duration: ${this.options.duration}ms`);
    console.log(`[LOADTEST] Ramp-up time: ${this.options.rampUpTime}ms`);

    this.results.startTime = Date.now();
    
    // Test scenarios
    const scenarios = [
      // API health check
      () => this.makeRequest('/health'),
      
      // Get all lights
      () => this.makeRequest('/api/lights'),
      
      // Get metrics
      () => this.makeRequest('/api/lights/metrics'),
      
      // Update random light state
      () => {
        const deviceId = `light-00${Math.floor(Math.random() * 10) + 1}`;
        const patch = {
          on: Math.random() > 0.5,
          brightness: Math.floor(Math.random() * 101),
          colorTemp: Math.floor(Math.random() * (6500 - 2700)) + 2700
        };
        return this.makeRequest(`/api/lights/${deviceId}/state`, 'PATCH', patch);
      },
      
      // Register new device (occasionally)
      () => {
        if (Math.random() < 0.1) { // 10% chance
          const deviceId = `test-light-${Date.now()}`;
          const device = {
            deviceId,
            name: `Test Light ${Math.floor(Math.random() * 1000)}`,
            room: ['Test Room', 'Demo Room', 'Load Test Room'][Math.floor(Math.random() * 3)]
          };
          return this.makeRequest('/api/lights', 'POST', device);
        }
        return this.makeRequest('/api/lights');
      }
    ];

    // Create concurrent users
    const users = [];
    for (let i = 0; i < this.options.concurrentUsers; i++) {
      users.push(this.createUser(scenarios, i));
    }

    // Wait for all users to complete or timeout
    await Promise.all([
      Promise.all(users),
      new Promise(resolve => setTimeout(resolve, this.options.duration))
    ]);

    this.results.endTime = Date.now();
    
    // Calculate statistics
    const stats = this.calculateStats();
    
    // Log results
    console.log('[LOADTEST] Test completed:', stats);
    
    return stats;
  }

  async createUser(scenarios, userId) {
    const startDelay = Math.random() * this.options.rampUpTime;
    await new Promise(resolve => setTimeout(resolve, startDelay));

    const endTime = Date.now() + this.options.duration;
    
    while (Date.now() < endTime) {
      try {
        const scenario = scenarios[Math.floor(Math.random() * scenarios.length)];
        await scenario();
        
        // Random delay between requests (100-1000ms)
        await new Promise(resolve => setTimeout(resolve, Math.random() * 900 + 100));
      } catch (error) {
        console.error(`[LOADTEST] User ${userId} error:`, error.message);
      }
    }
  }

  calculateStats() {
    const duration = this.results.endTime - this.results.startTime;
    const responseTimes = this.results.responseTimes;
    
    const stats = {
      duration,
      totalRequests: this.results.totalRequests,
      successfulRequests: this.results.successfulRequests,
      failedRequests: this.results.failedRequests,
      successRate: this.results.totalRequests > 0 ? 
        (this.results.successfulRequests / this.results.totalRequests * 100).toFixed(2) + '%' : '0%',
      requestsPerSecond: (this.results.totalRequests / (duration / 1000)).toFixed(2),
      
      responseTime: {
        min: Math.min(...responseTimes).toFixed(2),
        max: Math.max(...responseTimes).toFixed(2),
        avg: (responseTimes.reduce((a, b) => a + b, 0) / responseTimes.length).toFixed(2),
        p50: this.percentile(responseTimes, 50).toFixed(2),
        p95: this.percentile(responseTimes, 95).toFixed(2),
        p99: this.percentile(responseTimes, 99).toFixed(2)
      },
      
      errors: this.results.errors.slice(0, 10), // Top 10 errors
      timestamp: new Date().toISOString()
    };

    return stats;
  }

  percentile(arr, p) {
    const sorted = arr.slice().sort((a, b) => a - b);
    const index = Math.ceil(sorted.length * (p / 100)) - 1;
    return sorted[index] || 0;
  }

  printResults(stats) {
    console.log('\n[LOADTEST] ===== LOAD TEST RESULTS =====');
    console.log(`[LOADTEST] Duration: ${stats.duration}ms`);
    console.log(`[LOADTEST] Total Requests: ${stats.totalRequests}`);
    console.log(`[LOADTEST] Successful: ${stats.successfulRequests}`);
    console.log(`[LOADTEST] Failed: ${stats.failedRequests}`);
    console.log(`[LOADTEST] Success Rate: ${stats.successRate}`);
    console.log(`[LOADTEST] Requests/sec: ${stats.requestsPerSecond}`);
    console.log('\n[LOADTEST] Response Times (ms):');
    console.log(`[LOADTEST]   Min: ${stats.responseTime.min}`);
    console.log(`[LOADTEST]   Max: ${stats.responseTime.max}`);
    console.log(`[LOADTEST]   Avg: ${stats.responseTime.avg}`);
    console.log(`[LOADTEST]   P50: ${stats.responseTime.p50}`);
    console.log(`[LOADTEST]   P95: ${stats.responseTime.p95}`);
    console.log(`[LOADTEST]   P99: ${stats.responseTime.p99}`);
    
    if (stats.errors.length > 0) {
      console.log(`\n[LOADTEST] Errors (${stats.errors.length}):`);
      stats.errors.forEach((error, index) => {
        console.log(`[LOADTEST]   ${index + 1}. ${JSON.stringify(error)}`);
      });
    }
    
    console.log('[LOADTEST] ==============================\n');
  }
}

// Command line interface
async function main() {
  const args = process.argv.slice(2);
  const options = {};
  
  // Parse command line arguments
  for (let i = 0; i < args.length; i += 2) {
    const key = args[i].replace('--', '');
    const value = args[i + 1];
    if (value && !value.startsWith('--')) {
      options[key] = isNaN(value) ? value : parseInt(value);
    }
  }

  const tester = new LoadTester('http://localhost:3000', options);
  
  try {
    const results = await tester.runLoadTest();
    tester.printResults(results);
    
    // Exit with appropriate code
    process.exit(results.failedRequests > results.successfulRequests ? 1 : 0);
  } catch (error) {
    console.error('[LOADTEST] ❌ Load test failed:', error);
    process.exit(1);
  }
}

// Handle help
if (process.argv.includes('--help')) {
  console.log('Usage: node stressTest.js [options]');
  console.log('Options:');
  console.log('  --concurrentUsers <number>  Number of concurrent users (default: 50)');
  console.log('  --duration <number>         Test duration in milliseconds (default: 30000)');
  console.log('  --rampUpTime <number>       Ramp-up time in milliseconds (default: 5000)');
  console.log('  --help                      Show this help message');
  console.log('\nExamples:');
  console.log('  node stressTest.js --concurrentUsers 100 --duration 60000');
  console.log('  node stressTest.js --concurrentUsers 25 --duration 15000');
  process.exit(0);
}

// Run if called directly
if (require.main === module) {
  main();
}

module.exports = LoadTester;
