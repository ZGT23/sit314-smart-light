// Auto Scaling Simulator - Simulates AWS Auto Scaling behavior locally (No external dependencies)
require('dotenv').config({ path: require('path').join(__dirname, '../../.env') });
const http = require('http');

const API_BASE_URL = process.env.API_BASE_URL || 'http://localhost:3000/api/lights';
const HEALTH_CHECK_INTERVAL = 5000; // 5 seconds
const SCALE_UP_THRESHOLD = 80; // CPU usage percentage
const SCALE_DOWN_THRESHOLD = 30; // CPU usage percentage
const MIN_INSTANCES = 5;
const MAX_INSTANCES = 20;

class AutoScalingSimulator {
  constructor() {
    this.currentInstances = 10; // Start with 10 instances
    this.targetInstances = 10;
    this.isRunning = false;
    this.stats = {
      scaleUpEvents: 0,
      scaleDownEvents: 0,
      totalRequests: 0,
      startTime: Date.now()
    };
    this.loadPattern = 'normal'; // 'normal', 'increasing', 'decreasing', 'spike'
    this.loadCycle = 0;
  }

  async start() {
    console.log('🚀 Auto Scaling Simulator Starting...');
    console.log(`📊 Initial Configuration:`);
    console.log(`   - Min Instances: ${MIN_INSTANCES}`);
    console.log(`   - Max Instances: ${MAX_INSTANCES}`);
    console.log(`   - Current Instances: ${this.currentInstances}`);
    console.log(`   - Scale Up Threshold: ${SCALE_UP_THRESHOLD}%`);
    console.log(`   - Scale Down Threshold: ${SCALE_DOWN_THRESHOLD}%`);
    console.log(`   - Health Check Interval: ${HEALTH_CHECK_INTERVAL}ms\n`);

    this.isRunning = true;
    await this.monitorAndScale();
  }

  async monitorAndScale() {
    while (this.isRunning) {
      try {
        // Get system metrics
        const metrics = await this.getSystemMetrics();
        const cpuUsage = metrics.cpuUsage;
        const requestRate = metrics.requestRate;
        
        console.log(`📈 System Status: CPU ${cpuUsage.toFixed(1)}% | Requests/sec: ${requestRate.toFixed(1)} | Instances: ${this.currentInstances}`);

        // Auto Scaling Logic
        if (cpuUsage > SCALE_UP_THRESHOLD && this.currentInstances < MAX_INSTANCES) {
          await this.scaleUp();
        } else if (cpuUsage < SCALE_DOWN_THRESHOLD && this.currentInstances > MIN_INSTANCES) {
          await this.scaleDown();
        } else {
          console.log(`✅ System stable - no scaling needed`);
        }

        // Update load pattern for realistic simulation
        this.updateLoadPattern();

        // Wait before next check
        await new Promise(resolve => setTimeout(resolve, HEALTH_CHECK_INTERVAL));
        
      } catch (error) {
        console.error('❌ Monitoring error:', error.message);
        await new Promise(resolve => setTimeout(resolve, HEALTH_CHECK_INTERVAL));
      }
    }
  }

  updateLoadPattern() {
    this.loadCycle++;
    
    // Change load pattern every 20 cycles (100 seconds)
    if (this.loadCycle % 20 === 0) {
      const patterns = ['normal', 'increasing', 'decreasing', 'spike'];
      const currentIndex = patterns.indexOf(this.loadPattern);
      this.loadPattern = patterns[(currentIndex + 1) % patterns.length];
      console.log(`🔄 Load pattern changed to: ${this.loadPattern}`);
    }
  }

  async getSystemMetrics() {
    try {
      // Get API metrics using native http module
      const metrics = await this.httpGet(`${API_BASE_URL}/metrics`);
      const data = JSON.parse(metrics);
      
      // Create realistic CPU usage simulation based on load pattern
      let baseLoad;
      switch (this.loadPattern) {
        case 'increasing':
          baseLoad = 20 + (this.loadCycle % 20) * 3; // Gradually increase
          break;
        case 'decreasing':
          baseLoad = 80 - (this.loadCycle % 20) * 2; // Gradually decrease
          break;
        case 'spike':
          baseLoad = this.loadCycle % 10 < 3 ? 90 : 30; // Spikes every few cycles
          break;
        default: // normal
          baseLoad = 40 + Math.sin(this.loadCycle * 0.1) * 20; // Normal variation
      }
      
      // Add instance-based load and random variation
      const instanceLoad = this.currentInstances * 1.5;
      const randomVariation = Math.random() * 25;
      const timeBasedLoad = Math.sin(Date.now() / 15000) * 15;
      
      const cpuUsage = Math.min(95, Math.max(5, baseLoad + instanceLoad + randomVariation + timeBasedLoad));
      
      // Simulate request rate based on CPU usage
      const requestRate = Math.max(1, cpuUsage * 0.6 + Math.random() * 30);
      
      return {
        cpuUsage,
        requestRate,
        deviceCount: data.data?.devices?.total || 10,
        activeDevices: data.data?.devices?.active || 5
      };
    } catch (error) {
      // Fallback metrics if API is not available - create realistic simulation
      let baseLoad;
      switch (this.loadPattern) {
        case 'increasing':
          baseLoad = 25 + (this.loadCycle % 20) * 4;
          break;
        case 'decreasing':
          baseLoad = 85 - (this.loadCycle % 20) * 3;
          break;
        case 'spike':
          baseLoad = this.loadCycle % 12 < 4 ? 95 : 25;
          break;
        default:
          baseLoad = 45 + Math.sin(this.loadCycle * 0.15) * 25;
      }
      
      const instanceLoad = this.currentInstances * 2;
      const randomVariation = Math.random() * 30;
      const timeBasedLoad = Math.sin(Date.now() / 12000) * 20;
      
      const cpuUsage = Math.min(95, Math.max(10, baseLoad + instanceLoad + randomVariation + timeBasedLoad));
      const requestRate = Math.max(5, cpuUsage * 0.8 + Math.random() * 25);
      
      return {
        cpuUsage,
        requestRate,
        deviceCount: 10,
        activeDevices: Math.floor(Math.random() * 10)
      };
    }
  }

  async scaleUp() {
    const oldInstances = this.currentInstances;
    this.targetInstances = Math.min(this.currentInstances + 2, MAX_INSTANCES);
    this.currentInstances = this.targetInstances;
    this.stats.scaleUpEvents++;
    
    console.log(`🔺 SCALE UP: ${oldInstances} → ${this.currentInstances} instances`);
    console.log(`   Reason: High CPU usage detected`);
    
    // Simulate scaling delay
    await this.simulateScalingDelay();
    await this.generateLoad();
  }

  async scaleDown() {
    const oldInstances = this.currentInstances;
    this.targetInstances = Math.max(this.currentInstances - 1, MIN_INSTANCES);
    this.currentInstances = this.targetInstances;
    this.stats.scaleDownEvents++;
    
    console.log(`🔻 SCALE DOWN: ${oldInstances} → ${this.currentInstances} instances`);
    console.log(`   Reason: Low CPU usage detected`);
    
    // Simulate scaling delay
    await this.simulateScalingDelay();
  }

  async simulateScalingDelay() {
    console.log(`⏳ Scaling in progress... (simulating 30-60 seconds)`);
    await new Promise(resolve => setTimeout(resolve, 3000)); // 3 seconds for demo
  }

  async generateLoad() {
    console.log(`🔥 Generating load to test scaling...`);
    const loadPromises = [];
    
    for (let i = 0; i < this.currentInstances; i++) {
      loadPromises.push(this.simulateInstanceLoad(i + 1));
    }
    
    await Promise.all(loadPromises);
  }

  async simulateInstanceLoad(instanceId) {
    const requests = Math.floor(Math.random() * 10) + 5; // 5-15 requests per instance
    
    for (let i = 0; i < requests; i++) {
      try {
        // Simulate various API calls using native http
        const endpoints = [
          `${API_BASE_URL}`,
          `${API_BASE_URL}/metrics`,
          `${API_BASE_URL}/light-001/state`,
          `${API_BASE_URL}/light-002/state`,
          `${API_BASE_URL}/light-003/state`
        ];
        
        const endpoint = endpoints[Math.floor(Math.random() * endpoints.length)];
        
        if (endpoint.includes('/state')) {
          await this.httpPatch(endpoint, {
            on: Math.random() > 0.5,
            brightness: Math.floor(Math.random() * 101)
          });
        } else {
          await this.httpGet(endpoint);
        }
        
        this.stats.totalRequests++;
        
        // Small delay between requests
        await new Promise(resolve => setTimeout(resolve, Math.random() * 100));
        
      } catch (error) {
        // Ignore errors for demo purposes
      }
    }
    
    console.log(`📡 Instance ${instanceId} completed ${requests} requests`);
  }

  // Native HTTP GET method
  httpGet(url) {
    return new Promise((resolve, reject) => {
      const urlObj = new URL(url);
      const options = {
        hostname: urlObj.hostname,
        port: urlObj.port || 3000,
        path: urlObj.pathname + urlObj.search,
        method: 'GET',
        headers: {
          'Content-Type': 'application/json'
        }
      };

      const req = http.request(options, (res) => {
        let data = '';
        res.on('data', (chunk) => {
          data += chunk;
        });
        res.on('end', () => {
          resolve(data);
        });
      });

      req.on('error', (error) => {
        reject(error);
      });

      req.end();
    });
  }

  // Native HTTP PATCH method
  httpPatch(url, data) {
    return new Promise((resolve, reject) => {
      const urlObj = new URL(url);
      const postData = JSON.stringify(data);
      
      const options = {
        hostname: urlObj.hostname,
        port: urlObj.port || 3000,
        path: urlObj.pathname + urlObj.search,
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(postData)
        }
      };

      const req = http.request(options, (res) => {
        let responseData = '';
        res.on('data', (chunk) => {
          responseData += chunk;
        });
        res.on('end', () => {
          resolve(responseData);
        });
      });

      req.on('error', (error) => {
        reject(error);
      });

      req.write(postData);
      req.end();
    });
  }

  async stop() {
    console.log('\n🛑 Stopping Auto Scaling Simulator...');
    this.isRunning = false;
    
    const duration = (Date.now() - this.stats.startTime) / 1000;
    
    console.log('\n📊 Final Statistics:');
    console.log(`   - Total Runtime: ${duration.toFixed(1)} seconds`);
    console.log(`   - Scale Up Events: ${this.stats.scaleUpEvents}`);
    console.log(`   - Scale Down Events: ${this.stats.scaleDownEvents}`);
    console.log(`   - Total Requests: ${this.stats.totalRequests}`);
    console.log(`   - Final Instances: ${this.currentInstances}`);
    console.log(`   - Average Requests/sec: ${(this.stats.totalRequests / duration).toFixed(2)}`);
    
    console.log('\n✅ Auto Scaling Simulation Complete!');
  }

  // Interactive controls
  async addLoad() {
    console.log('🔥 Adding artificial load...');
    await this.generateLoad();
  }

  async reduceLoad() {
    console.log('❄️ Reducing load...');
    // Simulate reduced activity by waiting
    await new Promise(resolve => setTimeout(resolve, 2000));
  }
}

// CLI Interface
async function main() {
  const simulator = new AutoScalingSimulator();
  
  // Handle graceful shutdown
  process.on('SIGINT', async () => {
    await simulator.stop();
    process.exit(0);
  });
  
  // Start simulator
  await simulator.start();
}

// Run if called directly
if (require.main === module) {
  main().catch(console.error);
}

module.exports = AutoScalingSimulator;