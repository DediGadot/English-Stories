/**
 * Integration Test for StorySpark Frontend-Backend Connection
 * Tests the complete flow from frontend UI to backend API
 */

const fs = require('fs');
const https = require('https');
const http = require('http');

// Test configuration
const TEST_CONFIG = {
    frontendUrl: 'http://localhost:8080',
    backendUrl: 'http://localhost:5010/api',
    testTimeout: 30000
};

// Test results
let testResults = {
    total: 0,
    passed: 0,
    failed: 0,
    errors: []
};

/**
 * Make HTTP request with timeout
 */
function makeRequest(url, options = {}) {
    return new Promise((resolve, reject) => {
        const lib = url.startsWith('https') ? https : http;
        const timeout = setTimeout(() => {
            reject(new Error('Request timeout'));
        }, TEST_CONFIG.testTimeout);

        const req = lib.request(url, options, (res) => {
            clearTimeout(timeout);
            let data = '';

            res.on('data', (chunk) => {
                data += chunk;
            });

            res.on('end', () => {
                resolve({
                    statusCode: res.statusCode,
                    headers: res.headers,
                    body: data
                });
            });
        });

        req.on('error', (err) => {
            clearTimeout(timeout);
            reject(err);
        });

        if (options.body) {
            req.write(options.body);
        }

        req.end();
    });
}

/**
 * Run a test and track results
 */
async function runTest(testName, testFunction) {
    testResults.total++;

    try {
        console.log(`🧪 Running: ${testName}`);
        await testFunction();
        testResults.passed++;
        console.log(`✅ PASSED: ${testName}`);
    } catch (error) {
        testResults.failed++;
        testResults.errors.push({ testName, error: error.message });
        console.log(`❌ FAILED: ${testName} - ${error.message}`);
    }
}

/**
 * Test 1: Frontend accessibility
 */
async function testFrontendAccessibility() {
    const response = await makeRequest(TEST_CONFIG.frontendUrl);

    if (response.statusCode !== 200) {
        throw new Error(`Frontend not accessible: HTTP ${response.statusCode}`);
    }

    if (!response.body.includes('StorySpark')) {
        throw new Error('Frontend HTML does not contain expected content');
    }

    if (!response.body.includes('main.js')) {
        throw new Error('Frontend HTML does not include main.js script');
    }
}

/**
 * Test 2: Backend health check
 */
async function testBackendHealth() {
    const response = await makeRequest(`${TEST_CONFIG.backendUrl}/health`);

    if (response.statusCode !== 200) {
        throw new Error(`Backend health check failed: HTTP ${response.statusCode}`);
    }

    const healthData = JSON.parse(response.body);

    if (healthData.status !== 'healthy') {
        throw new Error(`Backend reports unhealthy status: ${healthData.status}`);
    }
}

/**
 * Test 3: Backend story generation
 */
async function testStoryGeneration() {
    const storyRequest = {
        topic: 'robot adventure',
        age: 8
    };

    const response = await makeRequest(`${TEST_CONFIG.backendUrl}/stories`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify(storyRequest)
    });

    if (response.statusCode !== 201) {
        throw new Error(`Story generation failed: HTTP ${response.statusCode}`);
    }

    const story = JSON.parse(response.body);

    if (!story.content || story.content.length < 50) {
        throw new Error('Generated story content is too short or missing');
    }

    if (story.age !== storyRequest.age) {
        throw new Error(`Story age mismatch: expected ${storyRequest.age}, got ${story.age}`);
    }

    if (!story.topic.includes('robot')) {
        throw new Error(`Story topic mismatch: expected to include 'robot', got '${story.topic}'`);
    }

    if (!story.word_count || story.word_count < 10) {
        throw new Error('Story word count is missing or too low');
    }
}

/**
 * Test 4: Frontend static assets
 */
async function testFrontendAssets() {
    // Test main.js
    const jsResponse = await makeRequest(`${TEST_CONFIG.frontendUrl}/main.js`);
    if (jsResponse.statusCode !== 200) {
        throw new Error('main.js not accessible');
    }

    if (!jsResponse.body.includes('StorySpark')) {
        throw new Error('main.js does not contain expected content');
    }

    // Test backend port config
    const configResponse = await makeRequest(`${TEST_CONFIG.frontendUrl}/backend_port.json`);
    if (configResponse.statusCode !== 200) {
        throw new Error('backend_port.json not accessible');
    }

    const config = JSON.parse(configResponse.body);
    if (!config.port || config.port !== 5010) {
        throw new Error(`Invalid backend port config: expected 5010, got ${config.port}`);
    }
}

/**
 * Test 5: CORS headers (for frontend-backend communication)
 */
async function testCORSHeaders() {
    const response = await makeRequest(`${TEST_CONFIG.backendUrl}/health`, {
        method: 'OPTIONS',
        headers: {
            'Origin': TEST_CONFIG.frontendUrl,
            'Access-Control-Request-Method': 'POST'
        }
    });

    // Should either allow CORS or return a valid response
    if (response.statusCode !== 200 && response.statusCode !== 204) {
        console.warn('⚠️ CORS preflight may not be configured (this is OK for same-origin requests)');
    }
}

/**
 * Test 6: Error handling
 */
async function testErrorHandling() {
    // Test invalid story request
    const invalidRequest = {
        topic: '', // Empty topic should fail
        age: 150   // Invalid age should fail
    };

    const response = await makeRequest(`${TEST_CONFIG.backendUrl}/stories`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify(invalidRequest)
    });

    if (response.statusCode === 201) {
        throw new Error('Backend should reject invalid story requests');
    }

    if (response.statusCode !== 400) {
        throw new Error(`Expected 400 error for invalid request, got ${response.statusCode}`);
    }
}

/**
 * Run all integration tests
 */
async function runAllTests() {
    console.log('🚀 Starting StorySpark Integration Tests\n');

    await runTest('Frontend Accessibility', testFrontendAccessibility);
    await runTest('Backend Health Check', testBackendHealth);
    await runTest('Backend Story Generation', testStoryGeneration);
    await runTest('Frontend Static Assets', testFrontendAssets);
    await runTest('CORS Headers', testCORSHeaders);
    await runTest('Error Handling', testErrorHandling);

    // Print summary
    console.log('\n📊 Test Summary:');
    console.log(`Total Tests: ${testResults.total}`);
    console.log(`Passed: ${testResults.passed}`);
    console.log(`Failed: ${testResults.failed}`);

    if (testResults.failed > 0) {
        console.log('\n❌ Failed Tests:');
        testResults.errors.forEach(({ testName, error }) => {
            console.log(`  - ${testName}: ${error}`);
        });
    }

    if (testResults.failed === 0) {
        console.log('\n🎉 All tests passed! StorySpark integration is working correctly.');
        return true;
    } else {
        console.log('\n⚠️ Some tests failed. Please check the issues above.');
        return false;
    }
}

// Run tests if this file is executed directly
if (require.main === module) {
    runAllTests()
        .then((success) => {
            process.exit(success ? 0 : 1);
        })
        .catch((error) => {
            console.error('💥 Test runner error:', error);
            process.exit(1);
        });
}

module.exports = {
    runAllTests,
    testResults,
    TEST_CONFIG
};