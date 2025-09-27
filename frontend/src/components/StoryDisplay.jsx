/**
 * Story Display Component
 *
 * Displays story content with interactive word selection for translation.
 * Handles word highlighting, selection, and translation popup.
 */

import React, { useState, useEffect, useRef } from 'react';
import './StoryDisplay.css';
import TranslationPopup from './TranslationPopup';
import configService from '../services/configService';
import apiService from '../services/apiService';

const StoryDisplay = ({ story, onError }) => {
  const [selectedWord, setSelectedWord] = useState(null);
  const [selectedWordPosition, setSelectedWordPosition] = useState(null);
  const [isTranslating, setIsTranslating] = useState(false);
  const [translation, setTranslation] = useState(null);
  const [translationError, setTranslationError] = useState(null);
  const [config, setConfig] = useState(null);
  const storyRef = useRef(null);

  useEffect(() => {
    // Load configuration
    const loadConfig = async () => {
      try {
        await configService.initialize();
        setConfig({
          theme: configService.getTheme(),
          animations: configService.getAnimationSettings()
        });
      } catch (error) {
        console.error('Failed to load configuration:', error);
      }
    };

    loadConfig();
  }, []);

  useEffect(() => {
    // Clear selection when story changes
    setSelectedWord(null);
    setSelectedWordPosition(null);
    setTranslation(null);
    setTranslationError(null);
  }, [story?.id]);

  const cleanWord = (word) => {
    // Remove punctuation and convert to lowercase
    return word.replace(/[^\w'-]/g, '').toLowerCase();
  };

  const isValidWord = (word) => {
    // Check if word is valid for translation
    const cleaned = cleanWord(word);
    if (!cleaned || cleaned.length < 2) return false;

    // Check if it's a number
    if (/^\d+$/.test(cleaned)) return false;

    // Check if it contains only valid characters
    return /^[a-zA-Z'-]+$/.test(cleaned);
  };

  const handleWordClick = (event, word, wordElement) => {
    event.preventDefault();

    const cleaned = cleanWord(word);
    if (!isValidWord(cleaned)) {
      return;
    }

    // Get word position for popup placement
    const rect = wordElement.getBoundingClientRect();
    const position = {
      x: rect.left + rect.width / 2,
      y: rect.top
    };

    setSelectedWord(cleaned);
    setSelectedWordPosition(position);
    setTranslation(null);
    setTranslationError(null);
  };

  const handleTranslate = async () => {
    if (!selectedWord) return;

    setIsTranslating(true);
    setTranslationError(null);

    try {
      const result = await apiService.translateWord(selectedWord, story?.id);
      setTranslation(result);
    } catch (error) {
      console.error('Translation failed:', error);

      let errorMessage = 'Translation failed. Please try again.';

      if (error.status === 429) {
        errorMessage = 'Too many translation requests. Please wait a moment.';
      } else if (error.status === 400) {
        errorMessage = `Cannot translate "${selectedWord}" - word not recognized.`;
      } else if (error.status === 503) {
        errorMessage = 'Translation service temporarily unavailable.';
      } else if (error.status === 0) {
        errorMessage = 'Unable to connect to translation service.';
      }

      setTranslationError(errorMessage);
    } finally {
      setIsTranslating(false);
    }
  };

  const handleCloseTranslation = () => {
    setSelectedWord(null);
    setSelectedWordPosition(null);
    setTranslation(null);
    setTranslationError(null);
  };

  const renderStoryContent = () => {
    if (!story?.content) return null;

    // Split content into words while preserving whitespace and punctuation
    const tokens = story.content.split(/(\s+)/);

    return tokens.map((token, index) => {
      if (/^\s+$/.test(token)) {
        // Whitespace
        return <span key={index}>{token}</span>;
      }

      // Word with potential punctuation
      const wordMatch = token.match(/^(\W*)([\w'-]+)(\W*)$/);
      if (!wordMatch) {
        // Not a word (probably punctuation only)
        return <span key={index}>{token}</span>;
      }

      const [, prefix, word, suffix] = wordMatch;
      const cleaned = cleanWord(word);
      const isSelectable = isValidWord(cleaned);
      const isSelected = selectedWord === cleaned;

      return (
        <span key={index}>
          {prefix}
          <span
            className={`story-word ${isSelectable ? 'selectable' : ''} ${isSelected ? 'selected' : ''}`}
            onClick={isSelectable ? (e) => handleWordClick(e, word, e.target) : undefined}
            role={isSelectable ? 'button' : undefined}
            tabIndex={isSelectable ? 0 : undefined}
            onKeyDown={isSelectable ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                handleWordClick(e, word, e.target);
              }
            } : undefined}
            aria-label={isSelectable ? `Translate "${word}"` : undefined}
          >
            {word}
          </span>
          {suffix}
        </span>
      );
    });
  };

  if (!story) {
    return (
      <div className="story-display empty">
        <div className="empty-state">
          <h3>No Story Selected</h3>
          <p>Generate a new story to get started!</p>
        </div>
      </div>
    );
  }

  if (!config) {
    return (
      <div className="story-display loading">
        <div className="loading-spinner">Loading...</div>
      </div>
    );
  }

  return (
    <div
      className="story-display"
      style={{
        '--primary-color': config.theme?.primaryColor || '#2196F3',
        '--secondary-color': config.theme?.secondaryColor || '#FFC107',
        '--success-color': config.theme?.successColor || '#4CAF50',
        '--animation-duration': `${config.animations?.durationNormal || 300}ms`
      }}
    >
      <div className="story-header">
        <div className="story-metadata">
          <h2 className="story-title">Story about "{story.topic}"</h2>
          <div className="story-info">
            <span className="story-age">Age: {story.age}</span>
            <span className="story-words">Words: {story.word_count || story.content.split(' ').length}</span>
            {story.created_at && (
              <span className="story-date">
                Created: {new Date(story.created_at).toLocaleDateString()}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="story-content" ref={storyRef} role="article" aria-label="Story content">
        <div className="story-text">
          {renderStoryContent()}
        </div>
      </div>

      {selectedWord && (
        <div className="translation-controls">
          <button
            onClick={handleTranslate}
            disabled={isTranslating}
            className={`translate-button ${isTranslating ? 'translating' : ''}`}
            aria-describedby={isTranslating ? 'translating-status' : undefined}
          >
            {isTranslating ? (
              <>
                <span className="button-spinner"></span>
                Translating...
              </>
            ) : (
              `Translate "${selectedWord}"`
            )}
          </button>

          <button
            onClick={handleCloseTranslation}
            className="close-selection-button"
            aria-label="Clear word selection"
          >
            ✕
          </button>

          {isTranslating && (
            <div
              id="translating-status"
              className="translating-status"
              role="status"
              aria-live="polite"
            >
              Getting Hebrew translation...
            </div>
          )}
        </div>
      )}

      {(translation || translationError) && selectedWordPosition && (
        <TranslationPopup
          word={selectedWord}
          translation={translation?.translation}
          error={translationError}
          position={selectedWordPosition}
          isVisible={true}
          onClose={handleCloseTranslation}
          onRetry={translationError ? handleTranslate : undefined}
        />
      )}

      <div className="story-instructions">
        <h3>How to Use</h3>
        <ul>
          <li>Click on any word in the story to select it</li>
          <li>Click "Translate" to see the Hebrew translation</li>
          <li>Selected words are highlighted in blue</li>
          <li>You can use keyboard navigation with Tab and Enter</li>
        </ul>
      </div>

      {/* Screen reader announcements */}
      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className="sr-only"
      >
        {selectedWord && `Selected word: ${selectedWord}`}
        {translation && `Translation: ${translation.translation}`}
        {translationError && `Translation error: ${translationError}`}
      </div>
    </div>
  );
};

export default StoryDisplay;