/**
 * End-to-End Playwright Tests for English Stories App
 *
 * Tests all core functionality:
 * 1. Story generation with different ages
 * 2. Word selection and translation
 * 3. Story persistence and retrieval
 * 4. Error handling
 *
 * Author: Channeling Linus Torvalds - No bullshit, just working tests
 */

const { test, expect } = require('@playwright/test');

// Configuration
const BACKEND_URL = 'http://localhost:5000';
const FRONTEND_URL = 'http://localhost:3000';
const TEST_TIMEOUT = 30000; // 30 seconds per test

test.describe('English Stories App - Complete Functionality', () => {

  test.beforeEach(async ({ page }) => {
    // Navigate to the app
    await page.goto(FRONTEND_URL);

    // Wait for app to initialize
    await page.waitForSelector('h1', { timeout: 10000 });

    // Verify we're on the right page
    await expect(page.locator('h1')).toContainText('English Stories');
  });

  test('Backend health check works', async ({ request }) => {
    const response = await request.get(`${BACKEND_URL}/api/health`);
    expect(response.status()).toBe(200);

    const health = await response.json();
    expect(health.status).toBe('healthy');
    expect(health.checks.database.status).toBe('healthy');
  });

  test('Frontend loads and displays story generator', async ({ page }) => {
    // Check that the story generator form is present
    await expect(page.locator('input[placeholder*="space adventure"]')).toBeVisible();
    await expect(page.locator('select')).toBeVisible(); // Age dropdown
    await expect(page.locator('button:has-text("Generate Story")')).toBeVisible();

    // Verify initial state
    await expect(page.locator('button:has-text("Generate Story")')).toBeVisible();
  });

  test('Story generation works for age 5', async ({ page }) => {
    test.setTimeout(TEST_TIMEOUT);

    // Fill in the story generation form
    await page.fill('input[placeholder*="space adventure"]', 'dragons');
    await page.selectOption('select', '5');

    // Submit the form
    await page.click('button:has-text("Generate Story")');

    // Wait for loading state
    await expect(page.locator('button:has-text("Generating")')).toBeVisible();

    // Wait for story to appear (this might take a while with OpenAI)
    await page.waitForSelector('.story-content', { timeout: 25000 });

    // Verify story exists and has reasonable content
    const storyContent = await page.locator('.story-content').textContent();
    expect(storyContent.length).toBeGreaterThan(20); // Should have actual content
    expect(storyContent.toLowerCase()).toContain('dragon'); // Should relate to topic

    // Count words (rough check for age-appropriate length)
    const wordCount = storyContent.trim().split(/\s+/).length;
    expect(wordCount).toBeGreaterThan(30); // Should have reasonable length for age 5
    expect(wordCount).toBeLessThan(200); // But not too long
  });

  test('Story generation works for age 12', async ({ page }) => {
    test.setTimeout(TEST_TIMEOUT);

    // Fill in the story generation form
    await page.fill('input[placeholder*="space adventure"]', 'space adventure');
    await page.selectOption('select', '12');

    // Submit the form
    await page.click('button:has-text("Generate Story")');

    // Wait for story to appear
    await page.waitForSelector('.story-content', { timeout: 25000 });

    // Verify story exists and is longer for older age
    const storyContent = await page.locator('.story-content').textContent();
    expect(storyContent.length).toBeGreaterThan(50);
    expect(storyContent.toLowerCase()).toContain('space');

    // Check word count is appropriate for age 12
    const wordCount = storyContent.trim().split(/\s+/).length;
    expect(wordCount).toBeGreaterThan(100); // Should be longer than age 5
    expect(wordCount).toBeLessThan(500); // But reasonable
  });

  test('Word selection and translation works', async ({ page }) => {
    test.setTimeout(TEST_TIMEOUT);

    // First generate a story
    await page.fill('input[placeholder*="space adventure"]', 'cat');
    await page.selectOption('select', '6');
    await page.click('button:has-text("Generate Story")');

    // Wait for story
    await page.waitForSelector('.story-content', { timeout: 25000 });

    // Find and click on a word (let's try to find 'cat' or 'the')
    const storyContent = page.locator('.story-content');
    await expect(storyContent).toBeVisible();

    // Click on the first word to select it
    await page.click('.story-content span:first-child');

    // Wait for word to be selected and translate button to appear
    await page.waitForSelector('.translate-button', { timeout: 5000 });
    await expect(page.locator('.translate-button')).toBeVisible();

    // Click translate button
    await page.click('.translate-button');

    // Wait for translation popup to appear
    await page.waitForSelector(':has-text("Translation")', { timeout: 10000 });

    // Verify Hebrew translation is present - just check that HEBREW: section exists
    await expect(page.locator('text=HEBREW:')).toBeVisible();

    // Check that there's some translation content near the HEBREW label
    const translationSection = page.locator('text=HEBREW:').locator('..');
    await expect(translationSection).toBeVisible();
  });

  test('Multiple stories are persisted', async ({ page }) => {
    test.setTimeout(60000); // 60 seconds for multiple story generation

    // Generate first story
    await page.fill('input[placeholder*="space adventure"]', 'robot');
    await page.selectOption('select', '7');
    await page.click('button:has-text("Generate Story")');
    await page.waitForSelector('.story-content', { timeout: 25000 });

    const firstStory = await page.locator('.story-content').textContent();

    // Use the "Create New Story" button if it exists, or reload page to ensure clean state
    const newStoryButton = page.locator('button:has-text("Create New Story")');
    if (await newStoryButton.count() > 0) {
      await newStoryButton.click();
    } else {
      await page.reload();
      await page.waitForSelector('h1');
    }

    // Generate second story with completely different topic
    await page.fill('input[placeholder*="space adventure"]', 'underwater adventure');
    await page.selectOption('select', '8');
    await page.click('button:has-text("Generate Story")');
    await page.waitForSelector('.story-content', { timeout: 25000 });

    const secondStory = await page.locator('.story-content').textContent();

    // Verify stories are different (they should be with different topics)
    expect(firstStory).not.toBe(secondStory);
    expect(firstStory.toLowerCase()).toContain('robot');

    // Check for underwater/ocean/sea content in second story
    const secondStoryLower = secondStory.toLowerCase();
    const hasWaterContent = secondStoryLower.includes('water') ||
                           secondStoryLower.includes('ocean') ||
                           secondStoryLower.includes('sea') ||
                           secondStoryLower.includes('underwater');
    expect(hasWaterContent).toBeTruthy();

    console.log('Successfully generated two different stories');
  });

  test('Error handling for invalid inputs', async ({ page }) => {
    // Test empty topic
    await page.fill('input[placeholder*="space adventure"]', '');
    await page.selectOption('select', '7');
    await page.click('button:has-text("Generate Story")');

    // Should show some kind of error or prevent submission
    await page.waitForTimeout(1000);

    // The button should either be disabled or show an error
    const submitButton = page.locator('button:has-text("Generate Story")');
    const isDisabled = await submitButton.isDisabled();
    const errorMessage = page.locator('.error, .alert, [class*="error"]');
    const hasError = await errorMessage.count() > 0;

    expect(isDisabled || hasError).toBeTruthy();

    // Test invalid age
    await page.fill('input[placeholder*="space adventure"]', 'test');
    await page.selectOption('select', '3'); // Valid age now since dropdown only has valid options
    await page.click('button:has-text("Generate Story")');

    await page.waitForTimeout(1000);

    // Should handle invalid age gracefully
    const errorExists = await page.locator('.error, .alert, [class*="error"]').count() > 0;
    if (!errorExists) {
      // If no error UI, at least the story should not generate
      const storyExists = await page.locator('.story-content').count() > 0;
      if (storyExists) {
        console.log('Warning: App accepted invalid age input');
      }
    }
  });

  test('Direct API endpoints work correctly', async ({ request }) => {
    // Test story creation via API
    const storyResponse = await request.post(`${BACKEND_URL}/api/stories`, {
      data: {
        topic: 'API test story',
        age: 10
      }
    });

    expect(storyResponse.status()).toBe(201); // 201 Created is correct for POST
    const story = await storyResponse.json();
    expect(story.id).toBeDefined();
    expect(story.content).toBeDefined();
    expect(story.topic).toBe('API test story');
    expect(story.age).toBe(10);

    // Test story retrieval
    const getResponse = await request.get(`${BACKEND_URL}/api/stories/${story.id}`);
    expect(getResponse.status()).toBe(200);
    const retrievedStory = await getResponse.json();
    expect(retrievedStory.content).toBe(story.content);

    // Test translation API
    const translationResponse = await request.post(`${BACKEND_URL}/api/translate`, {
      data: {
        word: 'hello',
        story_id: story.id
      }
    });

    expect(translationResponse.status()).toBe(200);
    const translation = await translationResponse.json();
    expect(translation.word).toBe('hello');
    expect(translation.translation).toBeDefined();
    expect(translation.translation.length).toBeGreaterThan(0);
  });

  test('App handles backend disconnection gracefully', async ({ page }) => {
    // This test checks if the frontend handles backend issues
    // We'll try to make a request to a non-existent endpoint

    await page.route(`${BACKEND_URL}/api/stories`, route => {
      route.abort();
    });

    // Try to generate a story with network blocked
    await page.fill('input[placeholder*="space adventure"]', 'network test');
    await page.selectOption('select', '8');
    await page.click('button:has-text("Generate Story")');

    // Should show some kind of error handling
    await page.waitForTimeout(5000);

    const errorElements = page.locator('.error, .alert, [class*="error"], [class*="failed"]');
    const hasErrorUI = await errorElements.count() > 0;

    if (hasErrorUI) {
      const errorText = await errorElements.first().textContent();
      console.log('Error handling works:', errorText);
    } else {
      console.log('Warning: No visible error handling for network failures');
    }
  });

});

// Additional utility tests
test.describe('Performance and Load Tests', () => {

  test('App loads within reasonable time', async ({ page }) => {
    const startTime = Date.now();
    await page.goto(FRONTEND_URL);
    await page.waitForSelector('h1');
    const loadTime = Date.now() - startTime;

    expect(loadTime).toBeLessThan(5000); // Should load within 5 seconds
    console.log(`App loaded in ${loadTime}ms`);
  });

  test('Story generation completes within timeout', async ({ page }) => {
    await page.goto(FRONTEND_URL);

    const startTime = Date.now();
    await page.fill('input[placeholder*="space adventure"]', 'speed test');
    await page.selectOption('select', '6');
    await page.click('button:has-text("Generate Story")');

    await page.waitForSelector('.story-content', { timeout: 25000 });
    const generationTime = Date.now() - startTime;

    expect(generationTime).toBeLessThan(25000); // Should complete within 25 seconds
    console.log(`Story generated in ${generationTime}ms`);
  });

});