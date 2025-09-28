// Basic functionality test script
const axios = require('axios');

const API_BASE = 'http://localhost:3000';

async function testBasicFunctionality() {
  console.log('🧪 Testing Basic Functionality...\n');
  
  try {
    // Test 1: Health Check
    console.log('1. Testing Health Check...');
    const healthResponse = await axios.get(`${API_BASE}/health`);
    console.log('✅ Health Check:', healthResponse.data.status);
    
    // Test 2: API Documentation
    console.log('\n2. Testing API Documentation...');
    const apiResponse = await axios.get(`${API_BASE}/`);
    console.log('✅ API Documentation:', apiResponse.data.service);
    
    // Test 3: Get Lights
    console.log('\n3. Testing Get Lights...');
    const lightsResponse = await axios.get(`${API_BASE}/api/lights`);
    console.log('✅ Get Lights:', `Found ${lightsResponse.data.count} devices`);
    
    // Test 4: Get Metrics
    console.log('\n4. Testing Get Metrics...');
    const metricsResponse = await axios.get(`${API_BASE}/api/lights/metrics`);
    console.log('✅ Get Metrics:', `Total devices: ${metricsResponse.data.data.devices.total}`);
    
    console.log('\n🎉 All basic tests passed!');
    console.log('\n📊 Test Summary:');
    console.log(`- Health Status: ${healthResponse.data.status}`);
    console.log(`- Device Count: ${lightsResponse.data.count}`);
    console.log(`- Environment: ${apiResponse.data.environment}`);
    
    return true;
  } catch (error) {
    console.error('❌ Test failed:', error.message);
    if (error.response) {
      console.error('Response status:', error.response.status);
      console.error('Response data:', error.response.data);
    }
    return false;
  }
}

// Run tests
if (require.main === module) {
  testBasicFunctionality()
    .then(success => {
      process.exit(success ? 0 : 1);
    })
    .catch(error => {
      console.error('Test runner error:', error);
      process.exit(1);
    });
}

module.exports = testBasicFunctionality;
