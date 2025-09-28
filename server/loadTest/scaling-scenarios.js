// Scaling Scenarios - Simulates real-world scaling events (No external dependencies)
require('dotenv').config({ path: require('path').join(__dirname, '../../.env') });
const http = require('http');

const API_BASE_URL = process.env.API_BASE_URL || 'http://localhost:3000/api/lights';

// Native HTTP GET method
function httpGet(url) {
  return new Promise((resolve, reject) => {
    const urlObj = new URL(url);
    const options = {
      hostname: urlObj.hostname,
      port: urlObj.port || 3000,
      path: urlObj.pathname + urlObj.search,
      method: 'GET',
      headers: { 'Content-Type': 'application/json' }
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => data += chunk);
      res.on('end', () => resolve({ status: res.statusCode, data }));
    });

    req.on('error', reject);
    req.end();
  });
}

// Native HTTP PATCH method
function httpPatch(url, data) {
  return new Promise((resolve, reject) => {
    const urlObj = new URL(url);
    const postData = JSON.stringify(data);
    
    const options = {
      hostname: urlObj.hostname,
      port: urlObj.port || 3000,
      path: urlObj.pathname,
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(postData)
      }
    };

    const req = http.request(options, (res) => {
      let responseData = '';
      res.on('data', (chunk) => responseData += chunk);
      res.on('end', () => resolve({ status: res.statusCode, data: responseData }));
    });

    req.on('error', reject);
    req.write(postData);
    req.end();
  });
}

class ScalingScenarios {
  constructor() {
    this.deviceIds = [
      'light-001', 'light-002', 'light-003', 'light-004', 'light-005',
      'light-006', 'light-007', 'light-008', 'light-009', 'light-010'
    ];
  }

  async runScenario(scenarioName) {
    console.log(`\n🎬 Running Scenario: ${scenarioName}`);
    console.log('='.repeat(50));

    switch (scenarioName) {
      case 'normal-load':
        await this.normalLoadScenario();
        break;
      case 'peak-traffic':
        await this.peakTrafficScenario();
        break;
      case 'gradual-increase':
        await this.gradualIncreaseScenario();
        break;
      case 'sudden-spike':
        await this.suddenSpikeScenario();
        break;
      case 'load-decrease':
        await this.loadDecreaseScenario();
        break;
      default:
        console.log('Available scenarios: normal-load, peak-traffic, gradual-increase, sudden-spike, load-decrease');
    }
  }

  async normalLoadScenario() {
    console.log('📊 Simulating normal business hours load...');
    
    for (let i = 0; i < 30; i++) {
      await this.generateModerateLoad();
      await this.delay(1000);
    }
  }

  async peakTrafficScenario() {
    console.log('🚀 Simulating peak traffic (should trigger scale-up)...');
    
    // Gradually increase load
    for (let intensity = 1; intensity <= 5; intensity++) {
      console.log(`   Intensity level: ${intensity}/5`);
      for (let i = 0; i < 10; i++) {
        await this.generateHighLoad(intensity);
        await this.delay(500);
      }
    }
  }

  async gradualIncreaseScenario() {
    console.log('📈 Simulating gradual load increase...');
    
    for (let users = 5; users <= 50; users += 5) {
      console.log(`   Simulating ${users} concurrent users...`);
      await this.generateConcurrentUsers(users);
      await this.delay(2000);
    }
  }

  async suddenSpikeScenario() {
    console.log('⚡ Simulating sudden traffic spike...');
    
    // Normal load for 10 seconds
    for (let i = 0; i < 10; i++) {
      await this.generateModerateLoad();
      await this.delay(1000);
    }
    
    // Sudden spike
    console.log('   🚨 TRAFFIC SPIKE DETECTED!');
    for (let i = 0; i < 20; i++) {
      await this.generateHighLoad(5);
      await this.delay(200);
    }
    
    // Gradual decrease
    console.log('   📉 Traffic returning to normal...');
    for (let i = 0; i < 15; i++) {
      await this.generateModerateLoad();
      await this.delay(1000);
    }
  }

  async loadDecreaseScenario() {
    console.log('📉 Simulating load decrease (should trigger scale-down)...');
    
    // High load first
    for (let i = 0; i < 20; i++) {
      await this.generateHighLoad(4);
      await this.delay(500);
    }
    
    // Gradual decrease
    for (let intensity = 4; intensity >= 1; intensity--) {
      console.log(`   Decreasing load to intensity: ${intensity}`);
      for (let i = 0; i < 10; i++) {
        await this.generateHighLoad(intensity);
        await this.delay(1000);
      }
    }
    
    // Very low load
    console.log('   Very low load - should trigger scale-down...');
    for (let i = 0; i < 30; i++) {
      await this.generateLowLoad();
      await this.delay(2000);
    }
  }

  async generateModerateLoad() {
    const promises = [];
    
    // 3-5 concurrent requests
    const requestCount = Math.floor(Math.random() * 3) + 3;
    
    for (let i = 0; i < requestCount; i++) {
      promises.push(this.makeRandomRequest());
    }
    
    await Promise.all(promises);
  }

  async generateHighLoad(intensity = 5) {
    const promises = [];
    
    // More requests based on intensity
    const requestCount = intensity * 3 + Math.floor(Math.random() * 5);
    
    for (let i = 0; i < requestCount; i++) {
      promises.push(this.makeRandomRequest());
    }
    
    await Promise.all(promises);
  }

  async generateLowLoad() {
    // Only 1-2 requests
    const requestCount = Math.floor(Math.random() * 2) + 1;
    
    for (let i = 0; i < requestCount; i++) {
      await this.makeRandomRequest();
    }
  }

  async generateConcurrentUsers(userCount) {
    const promises = [];
    
    for (let i = 0; i < userCount; i++) {
      promises.push(this.simulateUser(i + 1));
    }
    
    await Promise.all(promises);
  }

  async simulateUser(userId) {
    const requestCount = Math.floor(Math.random() * 5) + 1;
    
    for (let i = 0; i < requestCount; i++) {
      await this.makeRandomRequest();
      await this.delay(Math.random() * 100);
    }
  }

  async makeRandomRequest() {
    try {
      const requestType = Math.random();
      
      if (requestType < 0.4) {
        // Get lights list
        await httpGet(API_BASE_URL);
      } else if (requestType < 0.7) {
        // Get metrics
        await httpGet(`${API_BASE_URL}/metrics`);
      } else {
        // Update device state
        const deviceId = this.deviceIds[Math.floor(Math.random() * this.deviceIds.length)];
        await httpPatch(`${API_BASE_URL}/${deviceId}/state`, {
          on: Math.random() > 0.5,
          brightness: Math.floor(Math.random() * 101)
        });
      }
    } catch (error) {
      // Ignore errors for demo purposes
    }
  }

  delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  async runAllScenarios() {
    const scenarios = [
      'normal-load',
      'gradual-increase', 
      'peak-traffic',
      'sudden-spike',
      'load-decrease'
    ];

    console.log('🎭 Running All Scaling Scenarios');
    console.log('This will demonstrate auto-scaling behavior over ~10 minutes\n');

    for (const scenario of scenarios) {
      await this.runScenario(scenario);
      console.log('\n⏸️  Pausing between scenarios...');
      await this.delay(5000);
    }

    console.log('\n✅ All scenarios completed!');
  }
}

// CLI Interface
async function main() {
  const scenarios = new ScalingScenarios();
  const args = process.argv.slice(2);
  
  if (args.length === 0) {
    console.log('🎬 Scaling Scenarios Simulator');
    console.log('Usage: node scaling-scenarios.js [scenario-name]');
    console.log('\nAvailable scenarios:');
    console.log('  normal-load     - Normal business hours load');
    console.log('  peak-traffic    - Peak traffic (should scale up)');
    console.log('  gradual-increase - Gradually increasing load');
    console.log('  sudden-spike    - Sudden traffic spike');
    console.log('  load-decrease   - Decreasing load (should scale down)');
    console.log('  all             - Run all scenarios');
    return;
  }

  const scenarioName = args[0];
  
  if (scenarioName === 'all') {
    await scenarios.runAllScenarios();
  } else {
    await scenarios.runScenario(scenarioName);
  }
}

// Run if called directly
if (require.main === module) {
  main().catch(console.error);
}

module.exports = ScalingScenarios;