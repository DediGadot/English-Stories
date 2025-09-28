/**
 * Story Generator Component - Gamified Modern Version
 *
 * Form for generating new stories with topic and age inputs.
 * Features gamified UI elements and modern Tailwind styling.
 */

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Card, CardContent, CardHeader, CardTitle } from './ui/Card';
import { Button } from './ui/Button';
import configService from '../services/configService';
import apiService from '../services/apiService';

const StoryGenerator = ({ onStoryGenerated, onError }) => {
  const [topic, setTopic] = useState('');
  const [age, setAge] = useState(8);
  const [isGenerating, setIsGenerating] = useState(false);
  const [errors, setErrors] = useState({});
  const [config, setConfig] = useState(null);

  useEffect(() => {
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
    if (errors.topic) {
      setErrors(prev => ({ ...prev, topic: null }));
    }
  };

  const handleAgeChange = (event) => {
    setAge(parseInt(event.target.value, 10));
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
          {i} years old
        </option>
      );
    }

    return options;
  };

  if (!config) {
    return (
      <div className="flex items-center justify-center p-8">
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ duration: 2, repeat: Infinity, ease: "linear" }}
          className="w-8 h-8 border-4 border-primary-500 border-t-transparent rounded-full"
        />
        <span className="ml-3 text-gray-600">Loading...</span>
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="max-w-2xl mx-auto space-y-6"
    >
      {/* Header */}
      <div className="text-center space-y-2">
        <motion.h2
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.2 }}
          className="text-3xl font-bold text-gray-900"
        >
          ✨ Create Your Story
        </motion.h2>
        <p className="text-lg text-gray-600">
          Tell us what kind of adventure you'd like to hear!
        </p>
      </div>

      {/* Main Form */}
      <Card className="bg-gradient-to-br from-white to-blue-50 shadow-xl border-2 border-primary-100">
        <CardContent className="p-8">
          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Topic Input */}
            <div className="space-y-3">
              <label htmlFor="topic" className="block text-lg font-semibold text-gray-900">
                🎭 Story Topic *
              </label>
              <motion.div
                whileFocus={{ scale: 1.02 }}
                transition={{ type: "spring", stiffness: 300 }}
              >
                <input
                  id="topic"
                  type="text"
                  value={topic}
                  onChange={handleTopicChange}
                  disabled={isGenerating}
                  className={`w-full px-4 py-4 text-lg border-2 rounded-2xl transition-all duration-200
                    ${errors.topic
                      ? 'border-red-300 bg-red-50 focus:border-red-500 focus:ring-red-200'
                      : 'border-gray-300 bg-white focus:border-primary-500 focus:ring-primary-200'
                    }
                    focus:outline-none focus:ring-4 disabled:opacity-50 disabled:cursor-not-allowed
                    placeholder-gray-400`}
                  placeholder="e.g., space adventure, magical forest, friendly dragon"
                  autoFocus
                />
              </motion.div>

              <AnimatePresence>
                {errors.topic && (
                  <motion.div
                    initial={{ opacity: 0, y: -10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    className="flex items-center space-x-2 text-red-600 text-sm"
                  >
                    <span>⚠️</span>
                    <span>{errors.topic}</span>
                  </motion.div>
                )}
              </AnimatePresence>

              <p className="text-sm text-gray-500 flex items-center space-x-2">
                <span>💡</span>
                <span>What would you like your story to be about?</span>
              </p>
            </div>

            {/* Age Selector */}
            <div className="space-y-3">
              <label htmlFor="age" className="block text-lg font-semibold text-gray-900">
                🎂 Age *
              </label>
              <motion.div
                whileFocus={{ scale: 1.02 }}
                transition={{ type: "spring", stiffness: 300 }}
              >
                <select
                  id="age"
                  value={age}
                  onChange={handleAgeChange}
                  disabled={isGenerating}
                  className={`w-full px-4 py-4 text-lg border-2 rounded-2xl transition-all duration-200
                    ${errors.age
                      ? 'border-red-300 bg-red-50 focus:border-red-500 focus:ring-red-200'
                      : 'border-gray-300 bg-white focus:border-primary-500 focus:ring-primary-200'
                    }
                    focus:outline-none focus:ring-4 disabled:opacity-50 disabled:cursor-not-allowed`}
                >
                  {generateAgeOptions()}
                </select>
              </motion.div>

              <AnimatePresence>
                {errors.age && (
                  <motion.div
                    initial={{ opacity: 0, y: -10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    className="flex items-center space-x-2 text-red-600 text-sm"
                  >
                    <span>⚠️</span>
                    <span>{errors.age}</span>
                  </motion.div>
                )}
              </AnimatePresence>

              <p className="text-sm text-gray-500 flex items-center space-x-2">
                <span>🎯</span>
                <span>How old is the listener? This helps us create age-appropriate content.</span>
              </p>
            </div>

            {/* Submit Button */}
            <motion.div
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
            >
              <Button
                type="submit"
                disabled={isGenerating}
                size="xl"
                className="w-full text-xl py-6 bg-gradient-to-r from-primary-500 to-primary-600 hover:from-primary-600 hover:to-primary-700 disabled:opacity-50"
              >
                {isGenerating ? (
                  <div className="flex items-center justify-center space-x-3">
                    <motion.div
                      animate={{ rotate: 360 }}
                      transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                      className="w-6 h-6 border-3 border-white border-t-transparent rounded-full"
                    />
                    <span>Creating Magic...</span>
                  </div>
                ) : (
                  <div className="flex items-center justify-center space-x-2">
                    <span>🚀</span>
                    <span>Generate My Story</span>
                  </div>
                )}
              </Button>
            </motion.div>

            {/* Loading Status */}
            <AnimatePresence>
              {isGenerating && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  className="text-center p-4 bg-blue-50 rounded-2xl border border-blue-200"
                >
                  <p className="text-blue-700 font-medium">
                    ✨ Creating your story... This may take a few seconds!
                  </p>
                </motion.div>
              )}
            </AnimatePresence>
          </form>
        </CardContent>
      </Card>

      {/* Tips Section */}
      <Card className="bg-gradient-to-br from-yellow-50 to-orange-50 border-yellow-200">
        <CardHeader>
          <CardTitle className="flex items-center space-x-2 text-orange-800">
            <span>💡</span>
            <span>Tips for Amazing Stories</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-3 text-sm text-orange-700">
            <div className="flex items-start space-x-3">
              <span className="text-lg">🎯</span>
              <span><strong>Be specific:</strong> "underwater adventure with dolphins" works better than just "adventure"</span>
            </div>
            <div className="flex items-start space-x-3">
              <span className="text-lg">👤</span>
              <span><strong>Include characters:</strong> "brave princess" or "curious scientist"</span>
            </div>
            <div className="flex items-start space-x-3">
              <span className="text-lg">🏰</span>
              <span><strong>Add settings:</strong> "magical forest," "space station," or "ancient castle"</span>
            </div>
            <div className="flex items-start space-x-3">
              <span className="text-lg">❤️</span>
              <span><strong>Think about emotions:</strong> "friendship," "discovery," or "helping others"</span>
            </div>
          </div>
        </CardContent>
      </Card>
    </motion.div>
  );
};

export default StoryGenerator;