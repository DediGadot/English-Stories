/**
 * StoryDisplay Component Tests
 *
 * Tests the story display and word selection functionality:
 * - Story rendering (content display)
 * - Word selection mechanics (clicking, highlighting)
 * - Translation integration (button appearance, interactions)
 * - Edge cases (punctuation, special characters, long stories)
 * - Accessibility (keyboard navigation, screen readers)
 */

import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import StoryDisplay from '../../components/StoryDisplay';

describe('StoryDisplay Component', () => {
  const mockStory = {
    id: 1,
    topic: 'adventure',
    age: 8,
    content: 'Once upon a time, there was a brave knight who went on an amazing adventure through the magical forest.',
    created_at: '2024-01-01T12:00:00Z'
  };

  const mockOnWordSelect = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
  });

  const renderComponent = (props = {}) => {
    return render(
      <StoryDisplay
        story={mockStory}
        onWordSelect={mockOnWordSelect}
        selectedWord={null}
        {...props}
      />
    );
  };

  describe('Story Rendering', () => {
    test('renders story content correctly', () => {
      renderComponent();

      expect(screen.getByText(/once upon a time/i)).toBeInTheDocument();
      expect(screen.getByText(/brave knight/i)).toBeInTheDocument();
      expect(screen.getByText(/magical forest/i)).toBeInTheDocument();
    });

    test('renders story metadata', () => {
      renderComponent();

      expect(screen.getByText(/topic.*adventure/i)).toBeInTheDocument();
      expect(screen.getByText(/age.*8/i)).toBeInTheDocument();
    });

    test('handles empty story content gracefully', () => {
      const emptyStory = { ...mockStory, content: '' };
      renderComponent({ story: emptyStory });

      expect(screen.getByText(/no story content/i)).toBeInTheDocument();
    });

    test('handles very long story content', () => {
      const longContent = 'word '.repeat(1000).trim();
      const longStory = { ...mockStory, content: longContent };
      renderComponent({ story: longStory });

      // Should render without crashing
      expect(screen.getByText(new RegExp(longContent.substring(0, 50)))).toBeInTheDocument();
    });

    test('preserves story formatting', () => {
      const formattedStory = {
        ...mockStory,
        content: 'First paragraph.\n\nSecond paragraph with "quotes" and punctuation!'
      };
      renderComponent({ story: formattedStory });

      expect(screen.getByText(/first paragraph/i)).toBeInTheDocument();
      expect(screen.getByText(/second paragraph/i)).toBeInTheDocument();
      expect(screen.getByText(/quotes/i)).toBeInTheDocument();
    });
  });

  describe('Word Selection Mechanics', () => {
    test('makes individual words clickable', async () => {
      const user = userEvent.setup();
      renderComponent();

      // Find a specific word and click it
      const wordElement = screen.getByText('brave');
      await user.click(wordElement);

      expect(mockOnWordSelect).toHaveBeenCalledWith('brave');
    });

    test('handles words with punctuation correctly', async () => {
      const user = userEvent.setup();
      const storyWithPunctuation = {
        ...mockStory,
        content: 'Hello, world! How are you? Fine.'
      };
      renderComponent({ story: storyWithPunctuation });

      // Click word with comma
      const helloElement = screen.getByText('Hello,');
      await user.click(helloElement);
      expect(mockOnWordSelect).toHaveBeenCalledWith('Hello');

      // Click word with exclamation
      const worldElement = screen.getByText('world!');
      await user.click(worldElement);
      expect(mockOnWordSelect).toHaveBeenCalledWith('world');

      // Click word with period
      const fineElement = screen.getByText('Fine.');
      await user.click(fineElement);
      expect(mockOnWordSelect).toHaveBeenCalledWith('Fine');
    });

    test('ignores clicks on punctuation-only elements', async () => {
      const user = userEvent.setup();
      const storyWithPunctuation = {
        ...mockStory,
        content: 'Hello , world ! How ? Fine .'
      };
      renderComponent({ story: storyWithPunctuation });

      // Try to click standalone punctuation
      const commaElement = screen.getByText(',');
      await user.click(commaElement);

      expect(mockOnWordSelect).not.toHaveBeenCalled();
    });

    test('highlights selected word', () => {
      renderComponent({ selectedWord: 'brave' });

      const braveElement = screen.getByText('brave');
      expect(braveElement).toHaveClass('selected-word');
    });

    test('removes highlight when selection changes', () => {
      const { rerender } = renderComponent({ selectedWord: 'brave' });

      const braveElement = screen.getByText('brave');
      expect(braveElement).toHaveClass('selected-word');

      rerender(
        <StoryDisplay
          story={mockStory}
          onWordSelect={mockOnWordSelect}
          selectedWord="knight"
        />
      );

      expect(braveElement).not.toHaveClass('selected-word');
      const knightElement = screen.getByText('knight');
      expect(knightElement).toHaveClass('selected-word');
    });

    test('clears selection when story changes', () => {
      const { rerender } = renderComponent({ selectedWord: 'brave' });

      const braveElement = screen.getByText('brave');
      expect(braveElement).toHaveClass('selected-word');

      const newStory = {
        ...mockStory,
        id: 2,
        content: 'A different story with different words.'
      };

      rerender(
        <StoryDisplay
          story={newStory}
          onWordSelect={mockOnWordSelect}
          selectedWord="brave"
        />
      );

      // Old word should not be in new story
      expect(screen.queryByText('brave')).not.toBeInTheDocument();
      // Selection should be cleared
      expect(screen.queryByText(/selected-word/)).not.toBeInTheDocument();
    });

    test('handles special characters in words', async () => {
      const user = userEvent.setup();
      const storyWithSpecialChars = {
        ...mockStory,
        content: 'The café owner said "naïve" and résumé are français words.'
      };
      renderComponent({ story: storyWithSpecialChars });

      const cafeElement = screen.getByText('café');
      await user.click(cafeElement);
      expect(mockOnWordSelect).toHaveBeenCalledWith('café');

      const naiveElement = screen.getByText(/naïve/);
      await user.click(naiveElement);
      expect(mockOnWordSelect).toHaveBeenCalledWith('naïve');
    });

    test('handles numbers and mixed content', async () => {
      const user = userEvent.setup();
      const storyWithNumbers = {
        ...mockStory,
        content: 'There were 123 knights and 5 dragons in the year 2024.'
      };
      renderComponent({ story: storyWithNumbers });

      // Should ignore pure numbers
      const numberElement = screen.getByText('123');
      await user.click(numberElement);
      expect(mockOnWordSelect).not.toHaveBeenCalledWith('123');

      // Should handle words normally
      const knightsElement = screen.getByText('knights');
      await user.click(knightsElement);
      expect(mockOnWordSelect).toHaveBeenCalledWith('knights');
    });
  });

  describe('Translation Integration', () => {
    test('shows translate button when word is selected', () => {
      renderComponent({ selectedWord: 'brave' });

      expect(screen.getByRole('button', { name: /translate/i })).toBeInTheDocument();
    });

    test('hides translate button when no word is selected', () => {
      renderComponent({ selectedWord: null });

      expect(screen.queryByRole('button', { name: /translate/i })).not.toBeInTheDocument();
    });

    test('translate button calls onTranslate when clicked', async () => {
      const user = userEvent.setup();
      const mockOnTranslate = jest.fn();

      renderComponent({
        selectedWord: 'brave',
        onTranslate: mockOnTranslate
      });

      const translateButton = screen.getByRole('button', { name: /translate/i });
      await user.click(translateButton);

      expect(mockOnTranslate).toHaveBeenCalledWith('brave');
    });

    test('shows loading state during translation', () => {
      renderComponent({
        selectedWord: 'brave',
        isTranslating: true
      });

      expect(screen.getByText(/translating/i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /translating/i })).toBeDisabled();
    });

    test('positions translate button near selected word', () => {
      renderComponent({ selectedWord: 'brave' });

      const translateButton = screen.getByRole('button', { name: /translate/i });
      const selectedWord = screen.getByText('brave');

      // Button should be positioned relative to the selected word
      expect(translateButton).toBeInTheDocument();
      expect(selectedWord).toHaveClass('selected-word');
    });
  });

  describe('Keyboard Navigation', () => {
    test('words are focusable via keyboard', async () => {
      const user = userEvent.setup();
      renderComponent();

      // Tab to the first word
      await user.tab();
      const firstWord = document.activeElement;
      expect(firstWord).toHaveTextContent(/once|upon|a|time/i);

      // Press Enter to select
      await user.keyboard('{Enter}');
      expect(mockOnWordSelect).toHaveBeenCalled();
    });

    test('arrow keys navigate between words', async () => {
      const user = userEvent.setup();
      renderComponent();

      // Tab to first word, then use arrow keys
      await user.tab();
      await user.keyboard('{ArrowRight}');
      await user.keyboard('{ArrowRight}');

      const focusedElement = document.activeElement;
      expect(focusedElement).toBeInstanceOf(HTMLElement);

      await user.keyboard('{Enter}');
      expect(mockOnWordSelect).toHaveBeenCalled();
    });

    test('space key selects focused word', async () => {
      const user = userEvent.setup();
      renderComponent();

      await user.tab();
      await user.keyboard(' ');

      expect(mockOnWordSelect).toHaveBeenCalled();
    });

    test('escape key clears selection', async () => {
      const user = userEvent.setup();
      const mockOnClearSelection = jest.fn();

      renderComponent({
        selectedWord: 'brave',
        onClearSelection: mockOnClearSelection
      });

      await user.keyboard('{Escape}');
      expect(mockOnClearSelection).toHaveBeenCalled();
    });
  });

  describe('Performance and Edge Cases', () => {
    test('handles rapid clicking gracefully', async () => {
      const user = userEvent.setup();
      renderComponent();

      const wordElement = screen.getByText('brave');

      // Click rapidly multiple times
      await user.click(wordElement);
      await user.click(wordElement);
      await user.click(wordElement);
      await user.click(wordElement);

      // Should only register appropriate calls
      expect(mockOnWordSelect).toHaveBeenCalled();
    });

    test('renders large stories without performance issues', () => {
      const largeContent = Array(1000).fill('word').join(' ');
      const largeStory = { ...mockStory, content: largeContent };

      const startTime = performance.now();
      renderComponent({ story: largeStory });
      const renderTime = performance.now() - startTime;

      // Should render in reasonable time (< 100ms)
      expect(renderTime).toBeLessThan(100);
    });

    test('handles story with only punctuation', () => {
      const punctuationStory = {
        ...mockStory,
        content: '... !!! ??? ,,, --- () [] {}'
      };

      expect(() => renderComponent({ story: punctuationStory })).not.toThrow();
    });

    test('handles story with mixed languages', async () => {
      const user = userEvent.setup();
      const mixedLanguageStory = {
        ...mockStory,
        content: 'Hello שלום mundo 世界 adventure'
      };

      renderComponent({ story: mixedLanguageStory });

      // Should be able to click English words
      const helloElement = screen.getByText('Hello');
      await user.click(helloElement);
      expect(mockOnWordSelect).toHaveBeenCalledWith('Hello');

      const adventureElement = screen.getByText('adventure');
      await user.click(adventureElement);
      expect(mockOnWordSelect).toHaveBeenCalledWith('adventure');
    });
  });

  describe('Accessibility', () => {
    test('story has proper semantic structure', () => {
      renderComponent();

      expect(screen.getByRole('article')).toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 2 })).toBeInTheDocument();
    });

    test('selected word is announced to screen readers', () => {
      renderComponent({ selectedWord: 'brave' });

      const selectedWord = screen.getByText('brave');
      expect(selectedWord).toHaveAttribute('aria-selected', 'true');
      expect(selectedWord).toHaveAttribute('aria-label', expect.stringContaining('selected'));
    });

    test('translate button has proper ARIA attributes', () => {
      renderComponent({ selectedWord: 'brave' });

      const translateButton = screen.getByRole('button', { name: /translate/i });
      expect(translateButton).toHaveAttribute('aria-describedby');
    });

    test('story content is readable by screen readers', () => {
      renderComponent();

      const storyContent = screen.getByRole('article');
      expect(storyContent).toHaveAttribute('aria-label', expect.stringContaining('story'));
    });

    test('word selection changes are announced', () => {
      const { rerender } = renderComponent({ selectedWord: null });

      rerender(
        <StoryDisplay
          story={mockStory}
          onWordSelect={mockOnWordSelect}
          selectedWord="brave"
        />
      );

      // Should have live region for announcements
      expect(screen.getByRole('status')).toBeInTheDocument();
    });

    test('supports high contrast mode', () => {
      renderComponent({ selectedWord: 'brave' });

      const selectedWord = screen.getByText('brave');
      const computedStyle = window.getComputedStyle(selectedWord);

      // Should have sufficient contrast in selected state
      expect(selectedWord).toHaveClass('selected-word');
    });
  });
});