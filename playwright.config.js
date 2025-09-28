// Playwright Configuration for English Stories App
// @author Linus Torvalds approach - simple, effective, no bullshit

const { defineConfig, devices } = require('@playwright/test');

module.exports = defineConfig({
  testDir: './',
  testMatch: ['e2e-tests.js', 'playwright/**/*.test.js'],

  // Run tests in parallel but limit to avoid overwhelming OpenAI API
  fullyParallel: false,
  workers: 1, // One worker to avoid rate limiting

  // Fail fast - don't waste time
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 1, // Retry failed tests

  // Timeout settings
  timeout: 60000, // 60 seconds per test
  expect: {
    timeout: 10000, // 10 seconds for assertions
  },

  // Test output
  reporter: [
    ['list'], // Simple list output
    ['html', { outputFolder: 'playwright-report' }]
  ],

  // Global test setup
  use: {
    // Base URL for the frontend
    baseURL: 'http://localhost:3000',

    // Browser settings
    headless: true, // Run headless by default
    viewport: { width: 1280, height: 720 },

    // Capture screenshots on failure
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    trace: 'retain-on-failure',

    // Network settings
    ignoreHTTPSErrors: true,

    // Timeouts
    actionTimeout: 15000, // 15 seconds for actions
    navigationTimeout: 30000, // 30 seconds for navigation
  },

  // Test projects (browsers to test)
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
    // Add more browsers if needed
    // {
    //   name: 'firefox',
    //   use: { ...devices['Desktop Firefox'] },
    // },
  ],

  // Web server configuration
  webServer: [
    {
      command: 'echo "App should already be running on ports 5000 and 3012"',
      url: 'http://localhost:3000',
      reuseExistingServer: true,
      timeout: 5000,
    }
  ],
});
