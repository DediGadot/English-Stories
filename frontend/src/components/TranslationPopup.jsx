/**
 * Translation Popup Component
 *
 * Modal popup that displays Hebrew translations for selected words.
 * Handles positioning, focus management, and user interactions.
 */

import React, { useEffect, useRef, useState } from 'react';
import './TranslationPopup.css';
import configService from '../services/configService';

const TranslationPopup = ({
  word,
  translation,
  error,
  position,
  isVisible,
  onClose,
  onRetry
}) => {
  const popupRef = useRef(null);
  const [adjustedPosition, setAdjustedPosition] = useState(position);
  const [config, setConfig] = useState(null);

  useEffect(() => {
    // Load configuration
    const loadConfig = async () => {
      try {
        await configService.initialize();
        setConfig({
          theme: configService.getTheme(),
          animations: configService.getAnimationSettings()
        });
      } catch (err) {
        console.error('Failed to load configuration:', err);
      }
    };

    loadConfig();
  }, []);

  useEffect(() => {
    if (!isVisible || !position || !popupRef.current) return;

    // Adjust position to keep popup within viewport
    const popup = popupRef.current;
    const rect = popup.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;

    let newX = position.x;
    let newY = position.y;

    // Adjust horizontal position
    if (newX + rect.width / 2 > viewportWidth - 20) {
      newX = viewportWidth - rect.width - 20;
    } else if (newX - rect.width / 2 < 20) {
      newX = rect.width / 2 + 20;
    }

    // Adjust vertical position (show above the word)
    if (newY - rect.height - 10 < 20) {
      // If not enough space above, show below
      newY = position.y + 30;
    } else {
      newY = newY - rect.height - 10;
    }

    setAdjustedPosition({ x: newX, y: newY });
  }, [isVisible, position]);

  useEffect(() => {
    if (!isVisible) return;

    // Focus management
    const popup = popupRef.current;
    if (popup) {
      popup.focus();
    }

    // Handle Escape key
    const handleEscape = (event) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    // Handle click outside
    const handleClickOutside = (event) => {
      if (popup && !popup.contains(event.target)) {
        onClose();
      }
    };

    document.addEventListener('keydown', handleEscape);
    document.addEventListener('mousedown', handleClickOutside);

    return () => {
      document.removeEventListener('keydown', handleEscape);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isVisible, onClose]);

  const handleRetry = () => {
    if (onRetry) {
      onRetry();
    }
  };

  if (!isVisible || !word) {
    return null;
  }

  if (!config) {
    return null; // Wait for config to load
  }

  const popupStyle = adjustedPosition ? {
    left: adjustedPosition.x - 150, // Center the 300px wide popup
    top: adjustedPosition.y,
    '--primary-color': config.theme?.primaryColor || '#2196F3',
    '--error-color': config.theme?.errorColor || '#F44336',
    '--success-color': config.theme?.successColor || '#4CAF50',
    '--animation-duration': `${config.animations?.durationFast || 200}ms`
  } : {
    '--primary-color': config.theme?.primaryColor || '#2196F3',
    '--error-color': config.theme?.errorColor || '#F44336',
    '--success-color': config.theme?.successColor || '#4CAF50',
    '--animation-duration': `${config.animations?.durationFast || 200}ms`
  };

  return (
    <>
      {/* Backdrop */}
      <div className="translation-backdrop" onClick={onClose} />

      {/* Popup */}
      <div
        ref={popupRef}
        className="translation-popup"
        style={popupStyle}
        role="dialog"
        aria-modal="true"
        aria-labelledby="popup-title"
        aria-describedby="popup-content"
        tabIndex={-1}
      >
        <div className="popup-header">
          <h3 id="popup-title" className="popup-title">
            Translation
          </h3>
          <button
            onClick={onClose}
            className="popup-close-button"
            aria-label="Close translation popup"
          >
            ✕
          </button>
        </div>

        <div id="popup-content" className="popup-content">
          <div className="original-word">
            <span className="word-label">English:</span>
            <span className="word-text">{word}</span>
          </div>

          {translation && (
            <div className="translated-word">
              <span className="word-label">Hebrew:</span>
              <span className="word-text hebrew" dir="rtl" lang="he">
                {translation}
              </span>
            </div>
          )}

          {error && (
            <div className="translation-error" role="alert">
              <div className="error-icon">⚠️</div>
              <div className="error-message">
                <div className="error-title">Translation Failed</div>
                <div className="error-details">{error}</div>
                {onRetry && (
                  <button
                    onClick={handleRetry}
                    className="retry-button"
                    aria-label={`Retry translating "${word}"`}
                  >
                    Try Again
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="popup-footer">
          <div className="popup-instructions">
            Press <kbd>Esc</kbd> to close or click outside
          </div>
        </div>

        {/* Arrow pointing to the word */}
        <div className="popup-arrow" />
      </div>
    </>
  );
};

export default TranslationPopup;