// Simple Load Test Script
require('dotenv').config({ path: require('path').join(__dirname, '../../.env') });
const axios = require('axios');

const API_BASE_URL = process.env.API_BASE_URL || 'http://localhost:3000/api/lights';
const NUM_USERS = parseInt(process.env.NUM_USERS || '5');
const REQUESTS_PER_USER = parseInt(process.env.REQUESTS_PER_USER || '20');
const DELAY_BETWEEN_REQUESTS_MS = parseInt(process.env.DELAY_BETWEEN_REQUESTS_MS || '100');

const deviceIds = [
  'light-001', 'light-002', 'light-003', 'light-004', 'light-005',
  'light-006', 'light-007', 'light-008', 'light-009', 'light-010'
];

async function simulateUser(userId) {
  console.log(`[LoadTest] User ${userId} started simulation.`);
  let successfulRequests = 0;
  let failedRequests = 0;
  const startTime = Date.now();

  for (let i = 0; i < REQUESTS_PER_USER; i++) {
    const randomDeviceId = deviceIds[Math.floor(Math.random() * deviceIds.length)];
    const randomBrightness = Math.floor(Math.random() * 101);
    const randomOn = Math.random() > 0.5;

    try {
      // Simulate fetching lights
      await axios.get(API_BASE_URL);
      successfulRequests++;

      // Simulate updating a light's state
      await axios.patch(`${API_BASE_URL}/${randomDeviceId}/state`, {
        on: randomOn,
        brightness: randomBrightness
      });
      successfulRequests++;

      // Simulate fetching metrics
      await axios.get(`${API_BASE_URL}/metrics`);
      successfulRequests++;

      await new Promise(resolve => setTimeout(resolve, DELAY_BETWEEN_REQUESTS_MS));
    } catch (error) {
      failedRequests++;
      // console.error(`[LoadTest] User ${userId} request failed: ${error.message}`);
    }
  }

  const endTime = Date.now();
  const duration = (endTime - startTime) / 1000;
  console.log(`[LoadTest] User ${userId} finished in ${duration.toFixed(2)}s. Successful: ${successfulRequests}, Failed: ${failedRequests}`);
  return { successfulRequests, failedRequests, duration };
}

async function runStressTest() {
  console.log(`[LoadTest] Starting stress test with ${NUM_USERS} users, ${REQUESTS_PER_USER} requests/user.`);
  console.log(`[LoadTest] API Base URL: ${API_BASE_URL}`);
  
  const userPromises = [];
  for (let i = 1; i <= NUM_USERS; i++) {
    userPromises.push(simulateUser(i));
  }

  const results = await Promise.all(userPromises);

  const totalSuccessful = results.reduce((sum, r) => sum + r.successfulRequests, 0);
  const totalFailed = results.reduce((sum, r) => sum + r.failedRequests, 0);
  const totalDuration = Math.max(...results.map(r => r.duration)); // Max duration of any user

  console.log('\n[LoadTest] --- Stress Test Summary ---');
  console.log(`[LoadTest] Total Users: ${NUM_USERS}`);
  console.log(`[LoadTest] Total Requests: ${NUM_USERS * REQUESTS_PER_USER * 3}`); // 3 requests per loop
  console.log(`[LoadTest] Total Successful Requests: ${totalSuccessful}`);
  console.log(`[LoadTest] Total Failed Requests: ${totalFailed}`);
  console.log(`[LoadTest] Total Duration: ${totalDuration.toFixed(2)}s`);
  console.log(`[LoadTest] Requests Per Second (Approx): ${(totalSuccessful / totalDuration).toFixed(2)}`);
  console.log('[LoadTest] --- End of Summary ---');
}

// Run if called directly
if (require.main === module) {
  runStressTest().catch(console.error);
}

module.exports = runStressTest;
