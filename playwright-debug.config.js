// Simple Playwright Configuration for Debug Test
const { defineConfig, devices } = require('@playwright/test');

module.exports = defineConfig({
  testDir: './',
  testMatch: ['test_story_debug.js'],

  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: 0, // No retries for debug

  timeout: 120000, // 2 minutes per test
  expect: {
    timeout: 15000,
  },

  reporter: [
    ['list'],
    ['html', { outputFolder: 'debug-report' }]
  ],

  use: {
    headless: true, // Run headless for CI environment
    viewport: { width: 1280, height: 720 },
    screenshot: 'always',
    video: 'on',
    trace: 'on',
    actionTimeout: 30000,
    navigationTimeout: 60000,
  },

  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],

  // No webServer - we'll start it manually in the test
});