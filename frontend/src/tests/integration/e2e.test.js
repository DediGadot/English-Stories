/**
 * End-to-End Integration Tests
 *
 * Tests complete user workflows from frontend to backend:
 * - Full story generation and display flow
 * - Translation workflow with caching
 * - Error handling across the stack
 * - Real-world user scenarios
 * - Performance under realistic conditions
 */

import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import { rest } from 'msw';
import { setupServer } from 'msw/node';
import App from '../../App';

// Mock API server for realistic testing
const server = setupServer(
  // Story generation endpoint
  rest.post('/api/stories', (req, res, ctx) => {
    const { topic, age } = req.body;

    // Simulate realistic API delays
    const delay = age <= 5 ? 800 : age <= 12 ? 1200 : 1500;

    return res(
      ctx.delay(delay),
      ctx.json({
        id: Math.floor(Math.random() * 1000),
        topic,
        age,
        content: generateMockStory(topic, age),
        created_at: new Date().toISOString()
      })
    );
  }),

  // Translation endpoint
  rest.post('/api/translate', (req, res, ctx) => {
    const { word, story_id } = req.body;

    const translations = {
      'adventure': 'הרפתקה',
      'dragon': 'דרקון',
      'castle': 'טירה',
      'magical': 'קסום',
      'brave': 'אמיץ',
      'mysterious': 'מסתורי',
      'forest': 'יער',
      'knight': 'אביר'
    };

    // Simulate cache behavior
    const isCached = Math.random() > 0.3; // 70% chance of cache hit after first request
    const delay = isCached ? 50 : 400;

    return res(
      ctx.delay(delay),
      ctx.json({
        word,
        translation: translations[word.toLowerCase()] || 'תרגום',
        cached: isCached
      })
    );
  }),

  // Story listing endpoint
  rest.get('/api/stories', (req, res, ctx) => {
    return res(
      ctx.delay(200),
      ctx.json([
        {
          id: 1,
          topic: 'dragons',
          age: 8,
          content: 'A brave knight fought a dragon in a magical castle.',
          created_at: '2024-01-01T12:00:00Z'
        },
        {
          id: 2,
          topic: 'space',
          age: 12,
          content: 'An astronaut discovered a mysterious planet filled with alien creatures.',
          created_at: '2024-01-01T11:00:00Z'
        }
      ])
    );
  }),

  // Individual story retrieval
  rest.get('/api/stories/:id', (req, res, ctx) => {
    const { id } = req.params;
    return res(
      ctx.delay(100),
      ctx.json({
        id: parseInt(id),
        topic: 'retrieved story',
        age: 8,
        content: 'This is a retrieved story content.',
        created_at: '2024-01-01T12:00:00Z'
      })
    );
  })
);

// Helper function to generate mock story content
function generateMockStory(topic, age) {
  const templates = {
    young: `Once upon a time, there was a ${topic}. It was very happy and played all day. The end.`,
    medium: `In a magical land, a young hero discovered something amazing about ${topic}. After many adventures, they learned important lessons about friendship and courage.`,
    older: `Dr. Sarah Chen never expected her research into ${topic} would lead to the discovery of a lifetime. As she delved deeper into the mystery, she uncovered secrets that would change our understanding of the world forever.`
  };

  if (age <= 5) return templates.young;
  if (age <= 12) return templates.medium;
  return templates.older;
}

describe('End-to-End Application Flow', () => {
  beforeAll(() => server.listen());
  afterEach(() => server.resetHandlers());
  afterAll(() => server.close());

  describe('Complete Story Generation Workflow', () => {
    test('user can generate story and translate words successfully', async () => {
      const user = userEvent.setup();
      render(<App />);

      // Step 1: User enters topic and age
      const topicInput = screen.getByLabelText(/topic/i);
      const ageSelect = screen.getByLabelText(/age/i);
      const generateButton = screen.getByRole('button', { name: /generate story/i });

      await user.type(topicInput, 'magical adventure');
      await user.selectOptions(ageSelect, '8');

      // Step 2: Generate story
      await user.click(generateButton);

      // Should show loading state
      expect(screen.getByText(/generating/i)).toBeInTheDocument();

      // Wait for story to appear
      await waitFor(() => {
        expect(screen.getByText(/magical land/i)).toBeInTheDocument();
      }, { timeout: 3000 });

      // Step 3: Select a word for translation
      const wordToTranslate = screen.getByText('magical');
      await user.click(wordToTranslate);

      // Should show translate button
      expect(screen.getByRole('button', { name: /translate/i })).toBeInTheDocument();

      // Step 4: Translate the word
      const translateButton = screen.getByRole('button', { name: /translate/i });
      await user.click(translateButton);

      // Should show loading state for translation
      expect(screen.getByText(/translating/i)).toBeInTheDocument();

      // Wait for translation to appear
      await waitFor(() => {
        expect(screen.getByText('קסום')).toBeInTheDocument();
      }, { timeout: 1000 });

      // Step 5: Verify translation popup behavior
      expect(screen.getByRole('dialog')).toBeInTheDocument();
      expect(screen.getByText('magical')).toBeInTheDocument();
      expect(screen.getByText('קסום')).toBeInTheDocument();

      // Step 6: Close translation popup
      const closeButton = screen.getByRole('button', { name: /close/i });
      await user.click(closeButton);

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    test('user can view story history', async () => {
      const user = userEvent.setup();
      render(<App />);

      // Generate a story first
      const topicInput = screen.getByLabelText(/topic/i);
      const generateButton = screen.getByRole('button', { name: /generate story/i });

      await user.type(topicInput, 'dragons');
      await user.click(generateButton);

      await waitFor(() => {
        expect(screen.getByText(/magical land/i)).toBeInTheDocument();
      });

      // Navigate to story history
      const historyButton = screen.getByRole('button', { name: /story history/i });
      await user.click(historyButton);

      // Should show list of previous stories
      await waitFor(() => {
        expect(screen.getByText(/dragons/i)).toBeInTheDocument();
        expect(screen.getByText(/space/i)).toBeInTheDocument();
      });

      // Click on a story to view it
      const storyItem = screen.getByText(/brave knight/i);
      await user.click(storyItem);

      // Should display the selected story
      expect(screen.getByText(/brave knight fought a dragon/i)).toBeInTheDocument();
    });

    test('translation caching works correctly', async () => {
      const user = userEvent.setup();
      render(<App />);

      // Generate story with known words
      const topicInput = screen.getByLabelText(/topic/i);
      await user.type(topicInput, 'brave knight adventure');
      await user.click(screen.getByRole('button', { name: /generate story/i }));

      await waitFor(() => {
        expect(screen.getByText(/magical land/i)).toBeInTheDocument();
      });

      // Translate 'brave' for the first time
      await user.click(screen.getByText('brave'));
      await user.click(screen.getByRole('button', { name: /translate/i }));

      await waitFor(() => {
        expect(screen.getByText('אמיץ')).toBeInTheDocument();
      });

      // Close popup
      await user.click(screen.getByRole('button', { name: /close/i }));

      // Translate 'brave' again - should be faster (cached)
      const startTime = performance.now();
      await user.click(screen.getByText('brave'));
      await user.click(screen.getByRole('button', { name: /translate/i }));

      await waitFor(() => {
        expect(screen.getByText('אמיץ')).toBeInTheDocument();
      });

      const endTime = performance.now();
      const translationTime = endTime - startTime;

      // Cached translation should be fast (under 200ms)
      expect(translationTime).toBeLessThan(200);
    });
  });

  describe('Error Handling Scenarios', () => {
    test('handles backend service unavailable gracefully', async () => {
      // Mock server error
      server.use(
        rest.post('/api/stories', (req, res, ctx) => {
          return res(ctx.status(503), ctx.json({ error: 'Service temporarily unavailable' }));
        })
      );

      const user = userEvent.setup();
      render(<App />);

      const topicInput = screen.getByLabelText(/topic/i);
      await user.type(topicInput, 'adventure');
      await user.click(screen.getByRole('button', { name: /generate story/i }));

      // Should show appropriate error message
      await waitFor(() => {
        expect(screen.getByText(/service.*unavailable/i)).toBeInTheDocument();
      });

      // Form should be re-enabled for retry
      expect(screen.getByRole('button', { name: /generate story/i })).toBeEnabled();
    });

    test('handles network timeout during story generation', async () => {
      // Mock network timeout
      server.use(
        rest.post('/api/stories', (req, res, ctx) => {
          return res(ctx.delay(10000)); // Very long delay to simulate timeout
        })
      );

      const user = userEvent.setup();
      render(<App />);

      const topicInput = screen.getByLabelText(/topic/i);
      await user.type(topicInput, 'adventure');
      await user.click(screen.getByRole('button', { name: /generate story/i }));

      // Should show loading state
      expect(screen.getByText(/generating/i)).toBeInTheDocument();

      // After timeout, should show error
      await waitFor(() => {
        expect(screen.getByText(/timeout|network error/i)).toBeInTheDocument();
      }, { timeout: 8000 });
    });

    test('handles translation service errors', async () => {
      const user = userEvent.setup();
      render(<App />);

      // Generate story first
      const topicInput = screen.getByLabelText(/topic/i);
      await user.type(topicInput, 'adventure');
      await user.click(screen.getByRole('button', { name: /generate story/i }));

      await waitFor(() => {
        expect(screen.getByText(/magical land/i)).toBeInTheDocument();
      });

      // Mock translation error
      server.use(
        rest.post('/api/translate', (req, res, ctx) => {
          return res(ctx.status(502), ctx.json({ error: 'Translation service unavailable' }));
        })
      );

      // Try to translate a word
      await user.click(screen.getByText('magical'));
      await user.click(screen.getByRole('button', { name: /translate/i }));

      // Should show translation error
      await waitFor(() => {
        expect(screen.getByText(/translation.*unavailable/i)).toBeInTheDocument();
      });
    });

    test('handles malformed API responses', async () => {
      // Mock malformed response
      server.use(
        rest.post('/api/stories', (req, res, ctx) => {
          return res(ctx.json({ invalid: 'response structure' }));
        })
      );

      const user = userEvent.setup();
      render(<App />);

      const topicInput = screen.getByLabelText(/topic/i);
      await user.type(topicInput, 'adventure');
      await user.click(screen.getByRole('button', { name: /generate story/i }));

      // Should handle malformed response gracefully
      await waitFor(() => {
        expect(screen.getByText(/unexpected error|invalid response/i)).toBeInTheDocument();
      });
    });
  });

  describe('Performance Under Load', () => {
    test('application remains responsive during multiple operations', async () => {
      const user = userEvent.setup();
      render(<App />);

      // Perform multiple rapid operations
      const operations = [
        () => user.type(screen.getByLabelText(/topic/i), 'test1'),
        () => user.click(screen.getByRole('button', { name: /generate story/i })),
        () => user.type(screen.getByLabelText(/topic/i), 'test2'),
        () => user.click(screen.getByRole('button', { name: /story history/i }))
      ];

      const startTime = performance.now();

      // Execute operations rapidly
      for (const operation of operations) {
        await operation();
        await new Promise(resolve => setTimeout(resolve, 100)); // Small delay between operations
      }

      const endTime = performance.now();
      const totalTime = endTime - startTime;

      // Should complete all operations in reasonable time
      expect(totalTime).toBeLessThan(2000); // 2 seconds

      // UI should remain responsive
      expect(screen.getByLabelText(/topic/i)).toBeInTheDocument();
    });

    test('handles rapid translation requests without blocking UI', async () => {
      const user = userEvent.setup();
      render(<App />);

      // Generate story
      const topicInput = screen.getByLabelText(/topic/i);
      await user.type(topicInput, 'magical brave mysterious adventure');
      await user.click(screen.getByRole('button', { name: /generate story/i }));

      await waitFor(() => {
        expect(screen.getByText(/magical land/i)).toBeInTheDocument();
      });

      // Rapidly translate multiple words
      const wordsToTranslate = ['magical', 'brave', 'mysterious'];
      const startTime = performance.now();

      for (const word of wordsToTranslate) {
        await user.click(screen.getByText(word));
        await user.click(screen.getByRole('button', { name: /translate/i }));

        // Wait for translation to appear
        await waitFor(() => {
          expect(screen.getByRole('dialog')).toBeInTheDocument();
        });

        // Close popup
        await user.click(screen.getByRole('button', { name: /close/i }));
      }

      const endTime = performance.now();
      const totalTime = endTime - startTime;

      // Should handle multiple translations efficiently
      expect(totalTime).toBeLessThan(3000); // 3 seconds for 3 translations
    });
  });

  describe('Real User Scenarios', () => {
    test('parent creates bedtime story for 5-year-old', async () => {
      const user = userEvent.setup();
      render(<App />);

      // Parent enters child-appropriate topic
      await user.type(screen.getByLabelText(/topic/i), 'friendly animals');
      await user.selectOptions(screen.getByLabelText(/age/i), '5');
      await user.click(screen.getByRole('button', { name: /generate story/i }));

      // Wait for story
      await waitFor(() => {
        expect(screen.getByText(/magical land/i)).toBeInTheDocument();
      });

      // Child asks about a word
      await user.click(screen.getByText('magical'));
      await user.click(screen.getByRole('button', { name: /translate/i }));

      // Should show Hebrew translation
      await waitFor(() => {
        expect(screen.getByText('קסום')).toBeInTheDocument();
      });

      // Story should be age-appropriate length (short for 5-year-old)
      const storyContent = screen.getByText(/magical land/i).textContent;
      const wordCount = storyContent.split(' ').length;
      expect(wordCount).toBeLessThan(150); // Age-appropriate length
    });

    test('teacher creates educational story for classroom', async () => {
      const user = userEvent.setup();
      render(<App />);

      // Teacher creates story for older students
      await user.type(screen.getByLabelText(/topic/i), 'scientific discovery');
      await user.selectOptions(screen.getByLabelText(/age/i), '12');
      await user.click(screen.getByRole('button', { name: /generate story/i }));

      await waitFor(() => {
        expect(screen.getByText(/magical land/i)).toBeInTheDocument();
      });

      // Students translate multiple words during lesson
      const scientificWords = ['magical', 'adventure']; // In real story, these would be scientific terms

      for (const word of scientificWords) {
        await user.click(screen.getByText(word));
        await user.click(screen.getByRole('button', { name: /translate/i }));

        await waitFor(() => {
          expect(screen.getByRole('dialog')).toBeInTheDocument();
        });

        await user.click(screen.getByRole('button', { name: /close/i }));
      }

      // Should have created story appropriate for classroom use
      const storyContent = screen.getByText(/magical land/i).textContent;
      const wordCount = storyContent.split(' ').length;
      expect(wordCount).toBeGreaterThan(100); // More complex for older students
    });

    test('user browses and revisits previous stories', async () => {
      const user = userEvent.setup();
      render(<App />);

      // Create multiple stories
      const topics = ['dragons', 'space exploration', 'underwater adventure'];

      for (const topic of topics) {
        await user.clear(screen.getByLabelText(/topic/i));
        await user.type(screen.getByLabelText(/topic/i), topic);
        await user.click(screen.getByRole('button', { name: /generate story/i }));

        await waitFor(() => {
          expect(screen.getByText(/magical land/i)).toBeInTheDocument();
        });
      }

      // Browse story history
      await user.click(screen.getByRole('button', { name: /story history/i }));

      // Should see all created stories
      await waitFor(() => {
        expect(screen.getByText(/dragons/i)).toBeInTheDocument();
        expect(screen.getByText(/space/i)).toBeInTheDocument();
      });

      // Select and view an old story
      await user.click(screen.getByText(/dragons/i));

      // Should display the selected story
      expect(screen.getByText(/brave knight fought a dragon/i)).toBeInTheDocument();
    });
  });

  describe('Accessibility in Real Usage', () => {
    test('screen reader user can navigate complete workflow', async () => {
      const user = userEvent.setup();
      render(<App />);

      // Navigate using keyboard only
      await user.tab(); // Focus topic input
      await user.type(document.activeElement, 'adventure');

      await user.tab(); // Focus age selector
      await user.keyboard('{ArrowDown}{ArrowDown}'); // Select age 5

      await user.tab(); // Focus generate button
      await user.keyboard('{Enter}'); // Generate story

      await waitFor(() => {
        expect(screen.getByText(/magical land/i)).toBeInTheDocument();
      });

      // Navigate story content with keyboard
      await user.tab(); // Focus first word
      await user.keyboard('{Enter}'); // Select word

      // Translate button should be accessible
      await user.tab(); // Focus translate button
      await user.keyboard('{Enter}'); // Activate translation

      await waitFor(() => {
        expect(screen.getByRole('dialog')).toBeInTheDocument();
      });

      // Close with Escape key
      await user.keyboard('{Escape}');
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });
});