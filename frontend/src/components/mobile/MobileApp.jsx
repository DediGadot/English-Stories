/**
 * Mobile-First App Component - Luke Wroblewski's mobile UX principles
 * Bottom navigation, progressive disclosure, content-first design
 */

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import BottomNavigation from '../ui/BottomNavigation';
import MobileStoryList from './MobileStoryList';
import MobileStoryCreator from './MobileStoryCreator';
import MobileStoryReader from './MobileStoryReader';
import apiService from '../../services/apiService';
import configService from '../../services/configService';

const MobileApp = () => {
  // Core state
  const [currentView, setCurrentView] = useState('home');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  // Stories state
  const [stories, setStories] = useState([]);
  const [currentStory, setCurrentStory] = useState(null);

  // User preferences (smart defaults)
  const [userPrefs, setUserPrefs] = useState({
    defaultAge: 8,
    preferredGenres: ['adventure', 'friendship'],
    voiceEnabled: true,
    fontSize: 'md'
  });

  useEffect(() => {
    initializeApp();
  }, []);

  const initializeApp = async () => {
    try {
      setIsLoading(true);
      setError(null);

      // Initialize services
      await configService.initialize();
      await apiService.initialize();

      // Load user preferences from localStorage
      const savedPrefs = localStorage.getItem('userPreferences');
      if (savedPrefs) {
        setUserPrefs({ ...userPrefs, ...JSON.parse(savedPrefs) });
      }

      // Load some sample stories for demo
      setStories([
        {
          id: 1,
          title: 'The Magic Forest Adventure',
          topic: 'Magic and friendship',
          age: 8,
          preview: 'Emma discovered a hidden door behind the old oak tree that led to a magical forest filled with talking animals...',
          englishText: 'Emma discovered a hidden door behind the old oak tree that led to a magical forest filled with talking animals and glowing flowers. She met a wise owl named Oliver who taught her about friendship and courage. Together, they helped a lost bunny find its way home through the enchanted woods.',
          hebrewTranslation: 'אמה גילתה דלת נסתרת מאחורי עץ האלון הישן שהובילה ליער קסום מלא בחיות מדברות ופרחים זוהרים...',
          wordCount: 58,
          estimatedReadTime: 1,
          difficulty: 'easy',
          xpReward: 25,
          isRead: false,
          readProgress: 0,
          wordTranslations: {
            'magical': 'קסום',
            'forest': 'יער',
            'friendship': 'חברות',
            'courage': 'אומץ'
          }
        },
        {
          id: 2,
          title: 'Space Explorer Sarah',
          topic: 'Space adventure',
          age: 10,
          preview: 'Sarah built a rocket ship in her backyard and traveled to distant planets...',
          englishText: 'Sarah built a rocket ship in her backyard and traveled to distant planets where she made friends with alien creatures who taught her about the stars.',
          hebrewTranslation: 'שרה בנתה ספינת חלל בחצר האחורית שלה ונסעה לכוכבי לכת רחוקים...',
          wordCount: 32,
          estimatedReadTime: 1,
          difficulty: 'medium',
          xpReward: 35,
          isRead: true,
          readProgress: 1.0,
          wordTranslations: {
            'space': 'חלל',
            'rocket': 'רקטה',
            'planet': 'כוכב לכת',
            'alien': 'חייזר'
          }
        }
      ]);

      setIsLoading(false);
    } catch (initError) {
      console.error('App initialization failed:', initError);
      setError('Failed to load app. Please try again.');
      setIsLoading(false);
    }
  };

  const handleStoryGenerated = (story) => {
    // Apply smart defaults and enhancements
    const enhancedStory = {
      ...story,
      id: Date.now(),
      // Map backend response to expected structure
      englishText: story.content || story.englishText || '',
      title: story.title || `${story.topic.charAt(0).toUpperCase() + story.topic.slice(1)} Adventure`,
      preview: story.preview || (story.content ? story.content.substring(0, 100) + '...' : ''),
      wordCount: story.word_count || story.wordCount || (story.content ? story.content.split(' ').length : 0),
      // Initialize default values
      hebrewTranslation: '',
      wordTranslations: {},
      isRead: false,
      readProgress: 0,
      xpReward: Math.max(20, story.age * 3),
      difficulty: story.age < 8 ? 'easy' : story.age < 12 ? 'medium' : 'hard',
      estimatedReadTime: Math.ceil((story.wordCount || 0) / 100)
    };

    setStories(prev => [enhancedStory, ...prev]);
    setCurrentView('home');
    setError(null);

    // Update user preferences based on choices
    const newPrefs = {
      ...userPrefs,
      defaultAge: story.age,
      preferredGenres: [...new Set([...userPrefs.preferredGenres, story.topic.toLowerCase()])]
    };
    setUserPrefs(newPrefs);
    localStorage.setItem('userPreferences', JSON.stringify(newPrefs));
  };

  const handleStoryRead = (story) => {
    setCurrentStory(story);
    setCurrentView('read');
  };

  const handleStoryComplete = (story, stats) => {
    // Update story as read
    setStories(prev => prev.map(s =>
      s.id === story.id
        ? { ...s, isRead: true, readProgress: 1.0 }
        : s
    ));

    // Show completion feedback
    setError(null);

    // Return to home
    setCurrentView('home');
    setCurrentStory(null);

    // Could trigger XP animation here
  };

  const handleStartLearning = (story) => {
    // For now, just show a coming soon message
    setError('Word practice coming soon! 🎯');
    setTimeout(() => setError(null), 3000);
  };

  const handleError = (errorMessage) => {
    setError(errorMessage);
    setTimeout(() => setError(null), 5000);
  };

  // Loading screen
  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          className="text-center"
        >
          <motion.div
            animate={{ rotate: 360 }}
            transition={{ duration: 2, repeat: Infinity, ease: "linear" }}
            className="text-6xl mb-4"
          >
            📚
          </motion.div>
          <h2 className="text-xl font-semibold text-gray-900 mb-2">
            Loading Stories
          </h2>
          <p className="text-gray-600">Preparing your reading adventure...</p>
        </motion.div>
      </div>
    );
  }

  // Main app views
  const renderCurrentView = () => {
    switch (currentView) {
      case 'home':
        return (
          <MobileStoryList
            stories={stories}
            onRead={handleStoryRead}
            onStartLearning={handleStartLearning}
            loading={false}
          />
        );

      case 'create':
        return (
          <MobileStoryCreator
            onStoryGenerated={handleStoryGenerated}
            onError={handleError}
            onClose={() => setCurrentView('home')}
            defaultAge={userPrefs.defaultAge}
            preferredGenres={userPrefs.preferredGenres}
          />
        );

      case 'learn':
        return (
          <div className="flex flex-col items-center justify-center h-full p-6 text-center">
            <div className="text-6xl mb-4">🎯</div>
            <h2 className="text-2xl font-bold text-gray-900 mb-2">
              Learning Mode
            </h2>
            <p className="text-gray-600 mb-8">
              Word practice and flashcards coming soon!
            </p>
            <button
              onClick={() => setCurrentView('home')}
              className="px-6 py-3 bg-primary-500 text-white rounded-2xl font-medium"
            >
              Back to Stories
            </button>
          </div>
        );

      case 'profile':
        return (
          <div className="flex flex-col items-center justify-center h-full p-6 text-center">
            <div className="text-6xl mb-4">👤</div>
            <h2 className="text-2xl font-bold text-gray-900 mb-2">
              Your Profile
            </h2>
            <p className="text-gray-600 mb-4">
              Stories read: {stories.filter(s => s.isRead).length}
            </p>
            <p className="text-gray-600 mb-8">
              Preferred age: {userPrefs.defaultAge} years
            </p>
            <button
              onClick={() => setCurrentView('home')}
              className="px-6 py-3 bg-primary-500 text-white rounded-2xl font-medium"
            >
              Back to Stories
            </button>
          </div>
        );

      case 'read':
        return currentStory ? (
          <MobileStoryReader
            story={currentStory}
            onComplete={handleStoryComplete}
            onClose={() => setCurrentView('home')}
          />
        ) : null;

      default:
        return null;
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Global Error Toast */}
      <AnimatePresence>
        {error && (
          <motion.div
            initial={{ opacity: 0, y: -50 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -50 }}
            className="fixed top-4 left-4 right-4 z-50 bg-red-500 text-white px-4 py-3 rounded-2xl shadow-lg"
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">{error}</span>
              <button
                onClick={() => setError(null)}
                className="ml-3 text-white hover:text-gray-200"
              >
                ✕
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Content */}
      <main className="pb-20"> {/* Bottom padding for navigation */}
        <AnimatePresence mode="wait">
          <motion.div
            key={currentView}
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            transition={{ duration: 0.2 }}
            className="min-h-screen"
          >
            {renderCurrentView()}
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Bottom Navigation - Always visible except in reader */}
      {currentView !== 'read' && (
        <BottomNavigation
          currentView={currentView}
          onViewChange={setCurrentView}
        />
      )}
    </div>
  );
};

export default MobileApp;