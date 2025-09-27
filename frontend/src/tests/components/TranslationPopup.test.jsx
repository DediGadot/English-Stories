/**
 * TranslationPopup Component Tests
 *
 * Tests the translation popup functionality:
 * - Display behavior (positioning, visibility)
 * - Translation results (Hebrew text, error states)
 * - User interactions (closing, clicking outside)
 * - Loading states (during translation requests)
 * - Accessibility (focus management, screen reader support)
 */

import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import TranslationPopup from '../../components/TranslationPopup';

describe('TranslationPopup Component', () => {
  const mockOnClose = jest.fn();

  const defaultProps = {
    word: 'adventure',
    translation: 'הרפתקה',
    isVisible: true,
    isLoading: false,
    error: null,
    position: { x: 100, y: 200 },
    onClose: mockOnClose
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  const renderComponent = (props = {}) => {
    return render(
      <TranslationPopup
        {...defaultProps}
        {...props}
      />
    );
  };

  describe('Visibility and Display', () => {
    test('renders when visible', () => {
      renderComponent();

      expect(screen.getByRole('dialog')).toBeInTheDocument();
      expect(screen.getByText('adventure')).toBeInTheDocument();
      expect(screen.getByText('הרפתקה')).toBeInTheDocument();
    });

    test('does not render when not visible', () => {
      renderComponent({ isVisible: false });

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    test('positions popup at specified coordinates', () => {
      renderComponent({ position: { x: 150, y: 250 } });

      const popup = screen.getByRole('dialog');
      expect(popup).toHaveStyle({
        left: '150px',
        top: '250px'
      });
    });

    test('adjusts position to stay within viewport', () => {
      // Mock viewport dimensions
      Object.defineProperty(window, 'innerWidth', { value: 800, writable: true });
      Object.defineProperty(window, 'innerHeight', { value: 600, writable: true });

      // Position that would overflow
      renderComponent({ position: { x: 750, y: 550 } });

      const popup = screen.getByRole('dialog');
      const rect = popup.getBoundingClientRect();

      // Should be adjusted to stay within viewport
      expect(rect.right).toBeLessThanOrEqual(800);
      expect(rect.bottom).toBeLessThanOrEqual(600);
    });

    test('shows word and translation clearly', () => {
      renderComponent();

      expect(screen.getByText('adventure')).toHaveClass('original-word');
      expect(screen.getByText('הרפתקה')).toHaveClass('hebrew-translation');
    });
  });

  describe('Loading States', () => {
    test('shows loading spinner when loading', () => {
      renderComponent({
        isLoading: true,
        translation: null
      });

      expect(screen.getByRole('progressbar')).toBeInTheDocument();
      expect(screen.getByText(/translating/i)).toBeInTheDocument();
      expect(screen.queryByText('הרפתקה')).not.toBeInTheDocument();
    });

    test('hides loading spinner when translation arrives', () => {
      const { rerender } = renderComponent({
        isLoading: true,
        translation: null
      });

      expect(screen.getByRole('progressbar')).toBeInTheDocument();

      rerender(
        <TranslationPopup
          {...defaultProps}
          isLoading={false}
          translation="הרפתקה"
        />
      );

      expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
      expect(screen.getByText('הרפתקה')).toBeInTheDocument();
    });

    test('shows loading state with word being translated', () => {
      renderComponent({
        word: 'dragon',
        isLoading: true,
        translation: null
      });

      expect(screen.getByText('dragon')).toBeInTheDocument();
      expect(screen.getByText(/translating "dragon"/i)).toBeInTheDocument();
    });

    test('loading indicator is accessible', () => {
      renderComponent({
        isLoading: true,
        translation: null
      });

      const loadingIndicator = screen.getByRole('progressbar');
      expect(loadingIndicator).toHaveAttribute('aria-label', expect.stringContaining('translating'));
    });
  });

  describe('Error Handling', () => {
    test('shows error message when translation fails', () => {
      renderComponent({
        error: 'Translation failed',
        translation: null
      });

      expect(screen.getByText(/translation failed/i)).toBeInTheDocument();
      expect(screen.getByRole('alert')).toBeInTheDocument();
    });

    test('shows specific error for network issues', () => {
      renderComponent({
        error: 'Network timeout',
        translation: null
      });

      expect(screen.getByText(/network timeout/i)).toBeInTheDocument();
      expect(screen.getByText(/try again/i)).toBeInTheDocument();
    });

    test('shows specific error for unsupported words', () => {
      renderComponent({
        error: 'Word not found in dictionary',
        translation: null
      });

      expect(screen.getByText(/not found in dictionary/i)).toBeInTheDocument();
    });

    test('error message is announced to screen readers', () => {
      renderComponent({
        error: 'Translation failed',
        translation: null
      });

      const errorElement = screen.getByRole('alert');
      expect(errorElement).toHaveAttribute('aria-live', 'assertive');
    });

    test('shows retry button on error', async () => {
      const user = userEvent.setup();
      const mockOnRetry = jest.fn();

      renderComponent({
        error: 'Translation failed',
        translation: null,
        onRetry: mockOnRetry
      });

      const retryButton = screen.getByRole('button', { name: /try again/i });
      await user.click(retryButton);

      expect(mockOnRetry).toHaveBeenCalledWith('adventure');
    });
  });

  describe('User Interactions', () => {
    test('closes when close button is clicked', async () => {
      const user = userEvent.setup();
      renderComponent();

      const closeButton = screen.getByRole('button', { name: /close/i });
      await user.click(closeButton);

      expect(mockOnClose).toHaveBeenCalled();
    });

    test('closes when clicking outside popup', async () => {
      const user = userEvent.setup();
      renderComponent();

      // Click outside the popup
      await user.click(document.body);

      expect(mockOnClose).toHaveBeenCalled();
    });

    test('does not close when clicking inside popup', async () => {
      const user = userEvent.setup();
      renderComponent();

      const popup = screen.getByRole('dialog');
      await user.click(popup);

      expect(mockOnClose).not.toHaveBeenCalled();
    });

    test('closes on Escape key', async () => {
      const user = userEvent.setup();
      renderComponent();

      await user.keyboard('{Escape}');

      expect(mockOnClose).toHaveBeenCalled();
    });

    test('prevents event bubbling on popup click', async () => {
      const user = userEvent.setup();
      const mockBodyClick = jest.fn();
      document.body.addEventListener('click', mockBodyClick);

      renderComponent();

      const popup = screen.getByRole('dialog');
      await user.click(popup);

      expect(mockBodyClick).not.toHaveBeenCalled();

      document.body.removeEventListener('click', mockBodyClick);
    });
  });

  describe('Hebrew Text Handling', () => {
    test('displays Hebrew text with correct direction', () => {
      renderComponent();

      const hebrewText = screen.getByText('הרפתקה');
      expect(hebrewText).toHaveAttribute('dir', 'rtl');
      expect(hebrewText).toHaveClass('hebrew-translation');
    });

    test('handles long Hebrew translations', () => {
      const longHebrew = 'הרפתקה מדהימה ומעניינת מאוד עם דרקונים וקוסמים';
      renderComponent({ translation: longHebrew });

      const hebrewText = screen.getByText(longHebrew);
      expect(hebrewText).toBeInTheDocument();
      expect(hebrewText).toHaveAttribute('dir', 'rtl');
    });

    test('handles Hebrew text with punctuation', () => {
      const hebrewWithPunc = 'הרפתקה, מדהימה!';
      renderComponent({ translation: hebrewWithPunc });

      expect(screen.getByText(hebrewWithPunc)).toBeInTheDocument();
    });

    test('sets correct font for Hebrew text', () => {
      renderComponent();

      const hebrewText = screen.getByText('הרפתקה');
      const computedStyle = window.getComputedStyle(hebrewText);

      // Should use a font that supports Hebrew
      expect(computedStyle.fontFamily).toMatch(/hebrew|arial|sans-serif/i);
    });
  });

  describe('Focus Management', () => {
    test('focuses popup when it appears', () => {
      renderComponent();

      const popup = screen.getByRole('dialog');
      expect(popup).toHaveFocus();
    });

    test('returns focus to trigger element when closed', async () => {
      const user = userEvent.setup();

      // Create a trigger element
      const triggerElement = document.createElement('button');
      triggerElement.textContent = 'Trigger';
      document.body.appendChild(triggerElement);
      triggerElement.focus();

      renderComponent({ triggerElement });

      const closeButton = screen.getByRole('button', { name: /close/i });
      await user.click(closeButton);

      expect(triggerElement).toHaveFocus();

      document.body.removeChild(triggerElement);
    });

    test('traps focus within popup', async () => {
      const user = userEvent.setup();
      renderComponent();

      const popup = screen.getByRole('dialog');
      const closeButton = screen.getByRole('button', { name: /close/i });

      // Tab should cycle through focusable elements in popup
      expect(popup).toHaveFocus();

      await user.tab();
      expect(closeButton).toHaveFocus();

      await user.tab();
      expect(popup).toHaveFocus(); // Should wrap back to popup
    });

    test('handles Tab key correctly with retry button', async () => {
      const user = userEvent.setup();
      renderComponent({
        error: 'Translation failed',
        translation: null,
        onRetry: jest.fn()
      });

      const popup = screen.getByRole('dialog');
      const retryButton = screen.getByRole('button', { name: /try again/i });
      const closeButton = screen.getByRole('button', { name: /close/i });

      expect(popup).toHaveFocus();

      await user.tab();
      expect(retryButton).toHaveFocus();

      await user.tab();
      expect(closeButton).toHaveFocus();

      await user.tab();
      expect(popup).toHaveFocus(); // Should wrap back
    });
  });

  describe('Animation and Transitions', () => {
    test('applies entrance animation when appearing', () => {
      renderComponent();

      const popup = screen.getByRole('dialog');
      expect(popup).toHaveClass('popup-enter');
    });

    test('applies exit animation when closing', async () => {
      const user = userEvent.setup();
      renderComponent();

      const closeButton = screen.getByRole('button', { name: /close/i });
      await user.click(closeButton);

      const popup = screen.getByRole('dialog');
      expect(popup).toHaveClass('popup-exit');
    });
  });

  describe('Edge Cases and Error Scenarios', () => {
    test('handles null translation gracefully', () => {
      renderComponent({ translation: null });

      expect(screen.getByText('adventure')).toBeInTheDocument();
      expect(screen.queryByText('הרפתקה')).not.toBeInTheDocument();
    });

    test('handles undefined position', () => {
      renderComponent({ position: undefined });

      const popup = screen.getByRole('dialog');
      expect(popup).toBeInTheDocument(); // Should render without crashing
    });

    test('handles very long word names', () => {
      const longWord = 'supercalifragilisticexpialidocious';
      renderComponent({ word: longWord });

      expect(screen.getByText(longWord)).toBeInTheDocument();
    });

    test('handles position at viewport edges', () => {
      Object.defineProperty(window, 'innerWidth', { value: 800 });
      Object.defineProperty(window, 'innerHeight', { value: 600 });

      // Test all edge positions
      const edgePositions = [
        { x: 0, y: 0 },           // Top-left
        { x: 800, y: 0 },         // Top-right
        { x: 0, y: 600 },         // Bottom-left
        { x: 800, y: 600 }        // Bottom-right
      ];

      edgePositions.forEach(position => {
        const { unmount } = renderComponent({ position });
        expect(screen.getByRole('dialog')).toBeInTheDocument();
        unmount();
      });
    });

    test('handles rapid show/hide cycles', () => {
      const { rerender } = renderComponent({ isVisible: true });

      for (let i = 0; i < 10; i++) {
        rerender(
          <TranslationPopup
            {...defaultProps}
            isVisible={i % 2 === 0}
          />
        );
      }

      // Should handle rapid changes without crashing
      expect(screen.getByRole('dialog')).toBeInTheDocument();
    });
  });

  describe('Accessibility Compliance', () => {
    test('has proper ARIA attributes', () => {
      renderComponent();

      const popup = screen.getByRole('dialog');
      expect(popup).toHaveAttribute('aria-modal', 'true');
      expect(popup).toHaveAttribute('aria-labelledby');
      expect(popup).toHaveAttribute('aria-describedby');
    });

    test('supports screen reader announcements', () => {
      renderComponent();

      const hebrewText = screen.getByText('הרפתקה');
      expect(hebrewText).toHaveAttribute('aria-label', expect.stringContaining('Hebrew'));
    });

    test('provides context for screen readers', () => {
      renderComponent();

      const popup = screen.getByRole('dialog');
      const labelElement = document.getElementById(popup.getAttribute('aria-labelledby'));
      const descElement = document.getElementById(popup.getAttribute('aria-describedby'));

      expect(labelElement).toHaveTextContent(/translation/i);
      expect(descElement).toHaveTextContent(/hebrew translation/i);
    });

    test('keyboard navigation follows expected patterns', async () => {
      const user = userEvent.setup();
      renderComponent();

      // Should start with popup focused
      expect(screen.getByRole('dialog')).toHaveFocus();

      // Tab should move to close button
      await user.tab();
      expect(screen.getByRole('button', { name: /close/i })).toHaveFocus();

      // Shift+Tab should move back
      await user.tab({ shift: true });
      expect(screen.getByRole('dialog')).toHaveFocus();
    });
  });
});