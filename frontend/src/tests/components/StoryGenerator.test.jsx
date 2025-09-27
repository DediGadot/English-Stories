/**
 * StoryGenerator Component Tests
 *
 * Tests the story generation form under all realistic conditions:
 * - Valid form submissions (happy path)
 * - Form validation (users will submit garbage)
 * - Loading states (API calls take time)
 * - Error handling (APIs fail)
 * - User interaction edge cases (they will find ways to break it)
 */

import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import StoryGenerator from '../../components/StoryGenerator';
import * as apiService from '../../services/apiService';

// Mock the API service
jest.mock('../../services/apiService');
const mockApiService = apiService;

describe('StoryGenerator Component', () => {
  const mockOnStoryGenerated = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
  });

  const renderComponent = (props = {}) => {
    return render(
      <StoryGenerator
        onStoryGenerated={mockOnStoryGenerated}
        {...props}
      />
    );
  };

  describe('Initial Render', () => {
    test('renders all required form elements', () => {
      renderComponent();

      expect(screen.getByLabelText(/topic/i)).toBeInTheDocument();
      expect(screen.getByLabelText(/age/i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /generate story/i })).toBeInTheDocument();
    });

    test('topic input is focused on mount', () => {
      renderComponent();
      expect(screen.getByLabelText(/topic/i)).toHaveFocus();
    });

    test('generate button is enabled by default', () => {
      renderComponent();
      expect(screen.getByRole('button', { name: /generate story/i })).toBeEnabled();
    });

    test('age selector has appropriate range', () => {
      renderComponent();
      const ageSelect = screen.getByLabelText(/age/i);

      // Should have options from 3 to 99
      expect(ageSelect).toContainHTML('<option value="3">3</option>');
      expect(ageSelect).toContainHTML('<option value="99">99</option>');
      expect(ageSelect).not.toContainHTML('<option value="2">2</option>');
      expect(ageSelect).not.toContainHTML('<option value="100">100</option>');
    });
  });

  describe('Form Validation', () => {
    test('shows error for empty topic', async () => {
      const user = userEvent.setup();
      renderComponent();

      const submitButton = screen.getByRole('button', { name: /generate story/i });
      await user.click(submitButton);

      expect(screen.getByText(/topic is required/i)).toBeInTheDocument();
      expect(mockOnStoryGenerated).not.toHaveBeenCalled();
    });

    test('shows error for whitespace-only topic', async () => {
      const user = userEvent.setup();
      renderComponent();

      const topicInput = screen.getByLabelText(/topic/i);
      await user.type(topicInput, '   \t\n  ');

      const submitButton = screen.getByRole('button', { name: /generate story/i });
      await user.click(submitButton);

      expect(screen.getByText(/topic is required/i)).toBeInTheDocument();
    });

    test('shows error for topic that is too short', async () => {
      const user = userEvent.setup();
      renderComponent();

      const topicInput = screen.getByLabelText(/topic/i);
      await user.type(topicInput, 'a');

      const submitButton = screen.getByRole('button', { name: /generate story/i });
      await user.click(submitButton);

      expect(screen.getByText(/topic must be at least 2 characters/i)).toBeInTheDocument();
    });

    test('shows error for topic that is too long', async () => {
      const user = userEvent.setup();
      renderComponent();

      const topicInput = screen.getByLabelText(/topic/i);
      const longTopic = 'a'.repeat(101);
      await user.type(topicInput, longTopic);

      const submitButton = screen.getByRole('button', { name: /generate story/i });
      await user.click(submitButton);

      expect(screen.getByText(/topic must be less than 100 characters/i)).toBeInTheDocument();
    });

    test('accepts valid topic and age', async () => {
      const user = userEvent.setup();
      mockApiService.generateStory.mockResolvedValue({
        id: 1,
        topic: 'space adventure',
        age: 8,
        content: 'Once upon a time...'
      });

      renderComponent();

      const topicInput = screen.getByLabelText(/topic/i);
      const ageSelect = screen.getByLabelText(/age/i);

      await user.type(topicInput, 'space adventure');
      await user.selectOptions(ageSelect, '8');

      const submitButton = screen.getByRole('button', { name: /generate story/i });
      await user.click(submitButton);

      await waitFor(() => {
        expect(mockApiService.generateStory).toHaveBeenCalledWith('space adventure', 8);
        expect(mockOnStoryGenerated).toHaveBeenCalled();
      });
    });

    test('trims whitespace from topic before submission', async () => {
      const user = userEvent.setup();
      mockApiService.generateStory.mockResolvedValue({
        id: 1,
        topic: 'adventure',
        age: 8,
        content: 'Story content'
      });

      renderComponent();

      const topicInput = screen.getByLabelText(/topic/i);
      await user.type(topicInput, '  adventure  ');

      const submitButton = screen.getByRole('button', { name: /generate story/i });
      await user.click(submitButton);

      await waitFor(() => {
        expect(mockApiService.generateStory).toHaveBeenCalledWith('adventure', 3);
      });
    });
  });

  describe('Loading States', () => {
    test('shows loading state during story generation', async () => {
      const user = userEvent.setup();

      // Mock API call that takes time to resolve
      mockApiService.generateStory.mockImplementation(() =>
        new Promise(resolve => setTimeout(() => resolve({
          id: 1,
          topic: 'adventure',
          age: 8,
          content: 'Story content'
        }), 100))
      );

      renderComponent();

      const topicInput = screen.getByLabelText(/topic/i);
      await user.type(topicInput, 'adventure');

      const submitButton = screen.getByRole('button', { name: /generate story/i });
      await user.click(submitButton);

      // Should show loading state
      expect(screen.getByText(/generating/i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /generating/i })).toBeDisabled();

      // Wait for completion
      await waitFor(() => {
        expect(screen.queryByText(/generating/i)).not.toBeInTheDocument();
        expect(screen.getByRole('button', { name: /generate story/i })).toBeEnabled();
      });
    });

    test('disables form during loading', async () => {
      const user = userEvent.setup();

      mockApiService.generateStory.mockImplementation(() =>
        new Promise(resolve => setTimeout(() => resolve({
          id: 1,
          topic: 'adventure',
          age: 8,
          content: 'Story'
        }), 100))
      );

      renderComponent();

      const topicInput = screen.getByLabelText(/topic/i);
      const ageSelect = screen.getByLabelText(/age/i);
      await user.type(topicInput, 'adventure');

      const submitButton = screen.getByRole('button', { name: /generate story/i });
      await user.click(submitButton);

      // Form elements should be disabled during loading
      expect(topicInput).toBeDisabled();
      expect(ageSelect).toBeDisabled();
      expect(submitButton).toBeDisabled();

      await waitFor(() => {
        expect(topicInput).toBeEnabled();
        expect(ageSelect).toBeEnabled();
        expect(submitButton).toBeEnabled();
      });
    });
  });

  describe('Error Handling', () => {
    test('shows error message when API call fails', async () => {
      const user = userEvent.setup();
      mockApiService.generateStory.mockRejectedValue(new Error('API Error'));

      renderComponent();

      const topicInput = screen.getByLabelText(/topic/i);
      await user.type(topicInput, 'adventure');

      const submitButton = screen.getByRole('button', { name: /generate story/i });
      await user.click(submitButton);

      await waitFor(() => {
        expect(screen.getByText(/failed to generate story/i)).toBeInTheDocument();
      });

      // Form should be re-enabled after error
      expect(topicInput).toBeEnabled();
      expect(submitButton).toBeEnabled();
    });

    test('shows specific error for network timeout', async () => {
      const user = userEvent.setup();
      const timeoutError = new Error('Network timeout');
      timeoutError.name = 'TimeoutError';
      mockApiService.generateStory.mockRejectedValue(timeoutError);

      renderComponent();

      const topicInput = screen.getByLabelText(/topic/i);
      await user.type(topicInput, 'adventure');

      const submitButton = screen.getByRole('button', { name: /generate story/i });
      await user.click(submitButton);

      await waitFor(() => {
        expect(screen.getByText(/request timed out/i)).toBeInTheDocument();
        expect(screen.getByText(/please try again/i)).toBeInTheDocument();
      });
    });

    test('shows specific error for rate limiting', async () => {
      const user = userEvent.setup();
      const rateLimitError = new Error('Rate limit exceeded');
      rateLimitError.status = 429;
      mockApiService.generateStory.mockRejectedValue(rateLimitError);

      renderComponent();

      const topicInput = screen.getByLabelText(/topic/i);
      await user.type(topicInput, 'adventure');

      const submitButton = screen.getByRole('button', { name: /generate story/i });
      await user.click(submitButton);

      await waitFor(() => {
        expect(screen.getByText(/too many requests/i)).toBeInTheDocument();
        expect(screen.getByText(/wait a moment/i)).toBeInTheDocument();
      });
    });

    test('allows retry after error', async () => {
      const user = userEvent.setup();

      // First call fails, second succeeds
      mockApiService.generateStory
        .mockRejectedValueOnce(new Error('API Error'))
        .mockResolvedValueOnce({
          id: 1,
          topic: 'adventure',
          age: 8,
          content: 'Story content'
        });

      renderComponent();

      const topicInput = screen.getByLabelText(/topic/i);
      await user.type(topicInput, 'adventure');

      const submitButton = screen.getByRole('button', { name: /generate story/i });

      // First attempt - should fail
      await user.click(submitButton);
      await waitFor(() => {
        expect(screen.getByText(/failed to generate story/i)).toBeInTheDocument();
      });

      // Second attempt - should succeed
      await user.click(submitButton);
      await waitFor(() => {
        expect(mockOnStoryGenerated).toHaveBeenCalled();
        expect(screen.queryByText(/failed to generate story/i)).not.toBeInTheDocument();
      });
    });
  });

  describe('User Interaction Edge Cases', () => {
    test('prevents double submission during loading', async () => {
      const user = userEvent.setup();

      mockApiService.generateStory.mockImplementation(() =>
        new Promise(resolve => setTimeout(() => resolve({
          id: 1,
          topic: 'adventure',
          age: 8,
          content: 'Story'
        }), 100))
      );

      renderComponent();

      const topicInput = screen.getByLabelText(/topic/i);
      await user.type(topicInput, 'adventure');

      const submitButton = screen.getByRole('button', { name: /generate story/i });

      // Click multiple times rapidly
      await user.click(submitButton);
      await user.click(submitButton);
      await user.click(submitButton);

      await waitFor(() => {
        expect(mockApiService.generateStory).toHaveBeenCalledTimes(1);
      });
    });

    test('handles form submission via Enter key', async () => {
      const user = userEvent.setup();
      mockApiService.generateStory.mockResolvedValue({
        id: 1,
        topic: 'adventure',
        age: 8,
        content: 'Story'
      });

      renderComponent();

      const topicInput = screen.getByLabelText(/topic/i);
      await user.type(topicInput, 'adventure');
      await user.keyboard('{Enter}');

      await waitFor(() => {
        expect(mockApiService.generateStory).toHaveBeenCalledWith('adventure', 3);
      });
    });

    test('clears error message when user starts typing', async () => {
      const user = userEvent.setup();
      mockApiService.generateStory.mockRejectedValue(new Error('API Error'));

      renderComponent();

      const topicInput = screen.getByLabelText(/topic/i);
      await user.type(topicInput, 'adventure');

      const submitButton = screen.getByRole('button', { name: /generate story/i });
      await user.click(submitButton);

      await waitFor(() => {
        expect(screen.getByText(/failed to generate story/i)).toBeInTheDocument();
      });

      // Start typing - error should clear
      await user.type(topicInput, ' new');
      expect(screen.queryByText(/failed to generate story/i)).not.toBeInTheDocument();
    });

    test('handles special characters in topic gracefully', async () => {
      const user = userEvent.setup();
      mockApiService.generateStory.mockResolvedValue({
        id: 1,
        topic: 'café & piñata adventure!',
        age: 8,
        content: 'Story'
      });

      renderComponent();

      const topicInput = screen.getByLabelText(/topic/i);
      await user.type(topicInput, 'café & piñata adventure!');

      const submitButton = screen.getByRole('button', { name: /generate story/i });
      await user.click(submitButton);

      await waitFor(() => {
        expect(mockApiService.generateStory).toHaveBeenCalledWith('café & piñata adventure!', 3);
      });
    });

    test('maintains topic input when age changes', async () => {
      const user = userEvent.setup();
      renderComponent();

      const topicInput = screen.getByLabelText(/topic/i);
      const ageSelect = screen.getByLabelText(/age/i);

      await user.type(topicInput, 'space adventure');
      await user.selectOptions(ageSelect, '12');

      expect(topicInput).toHaveValue('space adventure');
    });
  });

  describe('Accessibility', () => {
    test('form has proper ARIA labels', () => {
      renderComponent();

      expect(screen.getByLabelText(/topic/i)).toHaveAttribute('aria-required', 'true');
      expect(screen.getByLabelText(/age/i)).toHaveAttribute('aria-required', 'true');
    });

    test('error messages are associated with form fields', async () => {
      const user = userEvent.setup();
      renderComponent();

      const submitButton = screen.getByRole('button', { name: /generate story/i });
      await user.click(submitButton);

      const topicInput = screen.getByLabelText(/topic/i);
      const errorMessage = screen.getByText(/topic is required/i);

      expect(topicInput).toHaveAttribute('aria-describedby');
      expect(errorMessage).toHaveAttribute('id', topicInput.getAttribute('aria-describedby'));
    });

    test('loading state is announced to screen readers', async () => {
      const user = userEvent.setup();
      mockApiService.generateStory.mockImplementation(() =>
        new Promise(resolve => setTimeout(() => resolve({
          id: 1,
          topic: 'adventure',
          age: 8,
          content: 'Story'
        }), 100))
      );

      renderComponent();

      const topicInput = screen.getByLabelText(/topic/i);
      await user.type(topicInput, 'adventure');

      const submitButton = screen.getByRole('button', { name: /generate story/i });
      await user.click(submitButton);

      expect(screen.getByText(/generating/i)).toHaveAttribute('aria-live', 'polite');
    });
  });
});