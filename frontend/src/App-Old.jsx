/**
 * Main App Component
 *
 * Root component that manages application state and coordinates
 * between story generation and display components.
 */

import React, { useState, useEffect } from 'react';
import './App.css';
import StoryGenerator from './components/StoryGenerator';
import StoryDisplay from './components/StoryDisplay';
import configService from './services/configService';
import apiService from './services/apiService';

function App() {
  const [currentStory, setCurrentStory] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [appConfig, setAppConfig] = useState(null);
  const [connectionStatus, setConnectionStatus] = useState('connecting');

  useEffect(() => {
    initializeApp();
  }, []);

  const initializeApp = async () => {
    try {
      setIsLoading(true);
      setError(null);
      setConnectionStatus('connecting');

      // Initialize configuration service
      await configService.initialize();

      // Initialize API service
      await apiService.initialize();

      // Test backend connection
      try {
        await apiService.checkHealth();
        setConnectionStatus('connected');
      } catch (healthError) {
        console.warn('Backend health check failed:', healthError);
        setConnectionStatus('disconnected');
      }

      // Load app configuration
      setAppConfig({
        name: configService.get('app.name', 'English Stories'),
        theme: configService.getTheme(),
        features: {
          storyGeneration: configService.isFeatureEnabled('storyGeneration'),
          translation: configService.isFeatureEnabled('translation'),
          storyHistory: configService.isFeatureEnabled('storyHistory')
        }
      });

      setIsLoading(false);

    } catch (initError) {
      console.error('App initialization failed:', initError);
      setError(`Failed to initialize application: ${initError.message}`);
      setConnectionStatus('error');
      setIsLoading(false);
    }
  };

  const handleStoryGenerated = (story) => {
    setCurrentStory(story);
    setError(null);

    // Scroll to story display
    setTimeout(() => {
      const storyElement = document.querySelector('.story-display');
      if (storyElement) {
        storyElement.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 100);
  };

  const handleError = (errorMessage) => {
    setError(errorMessage);

    // Auto-clear error after 10 seconds
    setTimeout(() => {
      setError(null);
    }, 10000);
  };

  const handleRetryConnection = async () => {
    await initializeApp();
  };

  const clearError = () => {
    setError(null);
  };

  const clearCurrentStory = () => {
    setCurrentStory(null);
  };

  if (isLoading) {
    return (
      <div className="app loading">
        <div className="loading-container">
          <div className="loading-spinner large"></div>
          <h2>Loading English Stories</h2>
          <p>Initializing application...</p>
        </div>
      </div>
    );
  }

  if (!appConfig) {
    return (
      <div className="app error">
        <div className="error-container">
          <h2>Configuration Error</h2>
          <p>Failed to load application configuration.</p>
          <button onClick={handleRetryConnection} className="retry-button">
            Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className="app"
      style={{
        '--primary-color': appConfig.theme?.primaryColor || '#2196F3',
        '--secondary-color': appConfig.theme?.secondaryColor || '#FFC107',
        '--background-color': appConfig.theme?.backgroundColor || '#FAFAFA',
        '--text-color': appConfig.theme?.textColor || '#212121',
        '--error-color': appConfig.theme?.errorColor || '#F44336',
        '--success-color': appConfig.theme?.successColor || '#4CAF50'
      }}
    >
      <header className="app-header">
        <div className="header-content">
          <h1 className="app-title">{appConfig.name}</h1>
          <p className="app-subtitle">
            Create engaging stories and learn Hebrew translations
          </p>

          {/* Connection status indicator */}
          <div className={`connection-status ${connectionStatus}`}>
            <span className="status-dot"></span>
            <span className="status-text">
              {connectionStatus === 'connected' && 'Connected to server'}
              {connectionStatus === 'connecting' && 'Connecting...'}
              {connectionStatus === 'disconnected' && 'Server unavailable'}
              {connectionStatus === 'error' && 'Connection error'}
            </span>
            {connectionStatus !== 'connected' && (
              <button onClick={handleRetryConnection} className="retry-connection">
                Retry
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="app-main">
        {/* Global error display */}
        {error && (
          <div className="error-banner" role="alert">
            <div className="error-content">
              <span className="error-icon">⚠️</span>
              <span className="error-message">{error}</span>
              <button onClick={clearError} className="error-close" aria-label="Dismiss error">
                ✕
              </button>
            </div>
          </div>
        )}

        {/* Main content area */}
        <div className="content-container">
          {/* Story Generator Section */}
          {appConfig.features.storyGeneration && (
            <section className="generator-section">
              <StoryGenerator
                onStoryGenerated={handleStoryGenerated}
                onError={handleError}
              />
            </section>
          )}

          {/* Story Display Section */}
          {appConfig.features.translation && (
            <section className="display-section">
              <StoryDisplay
                story={currentStory}
                onError={handleError}
              />
              {currentStory && (
                <div className="story-actions">
                  <button
                    onClick={clearCurrentStory}
                    className="clear-story-button"
                    aria-label="Clear current story and create a new one"
                  >
                    Create New Story
                  </button>
                </div>
              )}
            </section>
          )}

          {/* Feature disabled messages */}
          {!appConfig.features.storyGeneration && (
            <div className="feature-disabled">
              <h2>Story Generation Unavailable</h2>
              <p>Story generation is currently disabled.</p>
            </div>
          )}

          {!appConfig.features.translation && (
            <div className="feature-disabled">
              <h2>Translation Unavailable</h2>
              <p>Translation features are currently disabled.</p>
            </div>
          )}
        </div>
      </main>

      <footer className="app-footer">
        <div className="footer-content">
          <p>
            English Stories - Learn Hebrew through storytelling
          </p>
          <p className="footer-note">
            Stories are generated using AI. Translations are provided for educational purposes.
          </p>
        </div>
      </footer>

      {/* Accessibility announcements */}
      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className="sr-only"
      >
        {connectionStatus === 'connected' && 'Application ready'}
        {connectionStatus === 'disconnected' && 'Server connection lost'}
        {currentStory && `New story generated: ${currentStory.topic}`}
      </div>
    </div>
  );
}

export default App;