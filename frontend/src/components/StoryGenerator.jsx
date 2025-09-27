/**
 * Story Generator Component
 *
 * Form for generating new stories with topic and age inputs.
 * All validation rules and UI settings from configuration.
 */

import React, { useState, useEffect } from 'react';
import './StoryGenerator.css';
import configService from '../services/configService';
import apiService from '../services/apiService';

const StoryGenerator = ({ onStoryGenerated, onError }) => {
  const [topic, setTopic] = useState('');
  const [age, setAge] = useState(8);
  const [isGenerating, setIsGenerating] = useState(false);
  const [errors, setErrors] = useState({});
  const [config, setConfig] = useState(null);

  useEffect(() => {
    // Load configuration when component mounts
    const loadConfig = async () => {
      try {
        await configService.initialize();
        setConfig({
          topic: configService.getValidationRules('topic'),
          age: configService.getValidationRules('age'),
          theme: configService.getTheme(),
          animations: configService.getAnimationSettings()
        });
      } catch (error) {
        console.error('Failed to load configuration:', error);
        onError && onError('Failed to load application configuration');
      }
    };

    loadConfig();
  }, [onError]);

  const validateForm = () => {
    const newErrors = {};

    // Validate topic
    if (!topic || !topic.trim()) {
      newErrors.topic = 'Topic is required';
    } else {
      const trimmedTopic = topic.trim();
      const minLength = config?.topic?.minLength || 2;
      const maxLength = config?.topic?.maxLength || 100;

      if (trimmedTopic.length < minLength) {
        newErrors.topic = `Topic must be at least ${minLength} characters`;
      } else if (trimmedTopic.length > maxLength) {
        newErrors.topic = `Topic must be no more than ${maxLength} characters`;
      }
    }

    // Validate age
    const minAge = config?.age?.minValue || 3;
    const maxAge = config?.age?.maxValue || 99;

    if (age < minAge) {
      newErrors.age = `Age must be at least ${minAge}`;
    } else if (age > maxAge) {
      newErrors.age = `Age must be no more than ${maxAge}`;
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!validateForm()) {
      return;
    }

    setIsGenerating(true);
    setErrors({});

    try {
      const story = await apiService.generateStory(topic.trim(), age);
      onStoryGenerated && onStoryGenerated(story);

      // Clear form after successful generation
      setTopic('');
      setAge(8);

    } catch (error) {
      console.error('Story generation failed:', error);

      let errorMessage = 'Failed to generate story. Please try again.';

      if (error.status === 429) {
        errorMessage = 'Too many requests. Please wait a moment and try again.';
      } else if (error.status === 503) {
        errorMessage = 'Story generation service is temporarily unavailable. Please try again later.';
      } else if (error.status === 400) {
        errorMessage = error.message || 'Invalid input. Please check your topic and age.';
      } else if (error.status === 0) {
        errorMessage = 'Unable to connect to the server. Please check your connection.';
      }

      onError && onError(errorMessage);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleTopicChange = (event) => {
    setTopic(event.target.value);
    // Clear topic error when user starts typing
    if (errors.topic) {
      setErrors(prev => ({ ...prev, topic: null }));
    }
  };

  const handleAgeChange = (event) => {
    setAge(parseInt(event.target.value, 10));
    // Clear age error when user changes age
    if (errors.age) {
      setErrors(prev => ({ ...prev, age: null }));
    }
  };

  // Generate age options
  const generateAgeOptions = () => {
    const minAge = config?.age?.minValue || 3;
    const maxAge = config?.age?.maxValue || 99;
    const options = [];

    for (let i = minAge; i <= maxAge; i++) {
      options.push(
        <option key={i} value={i}>
          {i}
        </option>
      );
    }

    return options;
  };

  if (!config) {
    return (
      <div className="story-generator loading">
        <div className="loading-spinner">Loading...</div>
      </div>
    );
  }

  return (
    <div
      className="story-generator"
      style={{
        '--primary-color': config.theme?.primaryColor || '#2196F3',
        '--error-color': config.theme?.errorColor || '#F44336',
        '--animation-duration': `${config.animations?.durationNormal || 300}ms`
      }}
    >
      <div className="generator-header">
        <h2>Create a New Story</h2>
        <p>Tell us what kind of story you'd like to hear!</p>
      </div>

      <form onSubmit={handleSubmit} className="generator-form" noValidate>
        <div className="form-group">
          <label htmlFor="topic" className="form-label">
            Story Topic *
          </label>
          <input
            id="topic"
            type="text"
            value={topic}
            onChange={handleTopicChange}
            disabled={isGenerating}
            className={`form-input ${errors.topic ? 'error' : ''}`}
            placeholder="e.g., space adventure, magical forest, friendly dragon"
            aria-required="true"
            aria-describedby={errors.topic ? 'topic-error' : undefined}
            autoFocus
          />
          {errors.topic && (
            <div id="topic-error" className="error-message" role="alert">
              {errors.topic}
            </div>
          )}
          <div className="form-hint">
            What would you like your story to be about?
          </div>
        </div>

        <div className="form-group">
          <label htmlFor="age" className="form-label">
            Age *
          </label>
          <select
            id="age"
            value={age}
            onChange={handleAgeChange}
            disabled={isGenerating}
            className={`form-select ${errors.age ? 'error' : ''}`}
            aria-required="true"
            aria-describedby={errors.age ? 'age-error' : undefined}
          >
            {generateAgeOptions()}
          </select>
          {errors.age && (
            <div id="age-error" className="error-message" role="alert">
              {errors.age}
            </div>
          )}
          <div className="form-hint">
            How old is the listener? This helps us create age-appropriate content.
          </div>
        </div>

        <button
          type="submit"
          disabled={isGenerating}
          className={`generate-button ${isGenerating ? 'generating' : ''}`}
          aria-describedby={isGenerating ? 'generating-status' : undefined}
        >
          {isGenerating ? (
            <>
              <span className="button-spinner"></span>
              Generating Story...
            </>
          ) : (
            'Generate Story'
          )}
        </button>

        {isGenerating && (
          <div
            id="generating-status"
            className="generating-status"
            role="status"
            aria-live="polite"
          >
            Creating your story... This may take a few seconds.
          </div>
        )}
      </form>

      <div className="generator-tips">
        <h3>💡 Tips for Great Stories</h3>
        <ul>
          <li>Be specific: "underwater adventure with dolphins" works better than just "adventure"</li>
          <li>Include characters: "brave princess" or "curious scientist"</li>
          <li>Add settings: "magical forest," "space station," or "ancient castle"</li>
          <li>Think about emotions: "friendship," "discovery," or "helping others"</li>
        </ul>
      </div>
    </div>
  );
};

export default StoryGenerator;