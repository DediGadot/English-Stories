const { test, expect } = require('@playwright/test');

const FRONTEND_URL = process.env.ALTERNATIVE_FRONTEND_URL || 'http://localhost:3000';

/**
 * Deterministic storyboard payload used across intercepts.
 */
function buildStoryPayload({ withIllustrations }) {
  const baseScenes = [
    {
      scene_number: 1,
      text: 'Maya and Leo launch their tiny rocket towards the glittering night sky.',
      visual_description: 'Two children in a colourful rocket lifting off from a garden at dusk.',
      key_vocabulary: ['rocket', 'garden'],
      illustration_url: withIllustrations ? 'https://example.com/scene-1.png' : null,
    },
    {
      scene_number: 2,
      text: 'A friendly star named Sol asks them for help finding the way home.',
      visual_description: 'Friendly smiling star chatting with the children in space.',
      key_vocabulary: ['star', 'friendship'],
      illustration_url: withIllustrations ? 'https://example.com/scene-2.png' : null,
    },
    {
      scene_number: 3,
      text: 'They follow a swirling trail of planets and share snacks while reading the map.',
      visual_description: 'Kids eating snacks inside rocket with big map and colourful planets.',
      key_vocabulary: ['planets', 'map'],
      illustration_url: withIllustrations ? 'https://example.com/scene-3.png' : null,
    },
    {
      scene_number: 4,
      text: 'Sol settles back into the sky and sprinkles smiling stars above their garden.',
      visual_description: 'Back in the garden, night sky glowing with smiling stars.',
      key_vocabulary: ['stars', 'kindness'],
      illustration_url: withIllustrations ? 'https://example.com/scene-4.png' : null,
    },
  ];

  return {
    id: 9876,
    title: 'Sol Finds Home',
    age: 7,
    topic: 'space',
    word_count: 132,
    estimated_reading_time: 2,
    scenes: baseScenes,
    vocabulary_words: baseScenes
      .flatMap((scene) => scene.key_vocabulary)
      .map((word, index) => ({ english: word, hebrew: `תרגום-${index + 1}` })),
    content:
      'Maya and Leo launch their tiny rocket towards the glittering night sky. ' +
      'A friendly star named Sol asks them for help finding the way home. ' +
      'They follow a swirling trail of planets and share snacks while reading the map. ' +
      'Sol settles back into the sky and sprinkles smiling stars above their garden.',
  };
}

test.describe('Alternative frontend storyboard flow', () => {
  test('renders storyboard and images after story creation', async ({ page }) => {
    const initialStory = buildStoryPayload({ withIllustrations: false });
    const completedStory = buildStoryPayload({ withIllustrations: true });
    let capturedRequestBody = null;

    await page.route('**/api/stories', async (route) => {
      const request = route.request();
      if (request.method() === 'POST') {
        capturedRequestBody = JSON.parse(request.postData() || '{}');
        await route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify(initialStory),
        });
        return;
      }

      // Allow other methods (e.g., GET /api/stories?...) to hit the real backend if needed
      await route.fallback();
    });

    await page.route(`**/api/stories/${initialStory.id}`, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(completedStory),
      });
    });

    await page.goto(FRONTEND_URL, { waitUntil: 'networkidle' });

    // Select theme and age
    await page.locator('.theme-card[data-theme="space"]').click();
    await page.locator('.age-btn[data-age="6-8"]').click();

    // Ensure generate button is enabled and trigger story creation
    const generateButton = page.locator('#generateBtn');
    await expect(generateButton).toBeEnabled();
    await generateButton.click();

    // Verify request payload reaching backend
    await expect.poll(() => capturedRequestBody).not.toBeNull();
    expect(capturedRequestBody).toMatchObject({ topic: 'space', age: 6 });

    // Preview should render storyboard container with the correct number of panels
    const storyboard = page.locator('.storyboard-container');
    await expect(storyboard).toBeVisible();
    await expect(page.locator('.scene-panel')).toHaveCount(initialStory.scenes.length);

    // Success toast confirms the UI acknowledged story creation
    await expect(page.locator('.success-message')).toBeVisible();

    // Scene text and vocabulary chips are rendered
    for (const scene of initialStory.scenes) {
      await expect(page.locator(`[data-scene="${scene.scene_number}"] .scene-text`)).toContainText(scene.text);
      for (const word of scene.key_vocabulary) {
        await expect(
          page.locator(`[data-scene="${scene.scene_number}"] .scene-vocabulary .vocab-chip`, {
            hasText: word,
          })
        ).toBeVisible();
      }
    }

    // Vocabulary section contains combined vocabulary words
    await expect(page.locator('.vocabulary-section')).toContainText('Complete Vocabulary List');
    await expect(page.locator('.vocabulary-section')).toContainText('תרגום-1');

    // Wait for progressive illustration loader to fetch updated story (check runs every 3s)
    await page.waitForTimeout(3500);

    // Confirm illustrations appear after progressive update
    for (const scene of completedStory.scenes) {
      if (!scene.illustration_url) continue;
      await expect(
        page.locator(`[data-scene="${scene.scene_number}"] .illustration-box img[src="${scene.illustration_url}"]`)
      ).toBeVisible({ timeout: 5000 });
    }
  });
});
