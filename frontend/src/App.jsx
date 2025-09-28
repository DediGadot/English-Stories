/**
 * Adaptive App Component - Mobile-first with desktop enhancement
 * Following Luke Wroblewski's progressive enhancement principles
 */

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Button } from './components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from './components/ui/Card';
import PlayerProfile from './components/gamification/PlayerProfile';
import { StoryGrid } from './components/story/StoryCard';
import StoryReader from './components/story/StoryReader';
import FlashcardMode from './components/learning/FlashcardMode';
import StoryGenerator from './components/StoryGenerator';
import MobileApp from './components/mobile/MobileApp';
import configService from './services/configService';
import apiService from './services/apiService';

function App() {
  // Device detection
  const [isMobile, setIsMobile] = useState(false);

  // App state
  const [currentView, setCurrentView] = useState('home'); // home, create, read, learn
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [appConfig, setAppConfig] = useState(null);

  // Player state
  const [player, setPlayer] = useState({
    name: 'Young Reader',
    level: 1,
    currentXP: 150,
    xpToNext: 300,
    totalXP: 150,
    streak: 3,
    storiesRead: 12,
    wordsLearned: 45,
    achievements: [
      { id: 'first-story', title: 'First Story', unlocked: true },
      { id: 'word-wizard', title: 'Word Wizard', unlocked: true },
      { id: 'speed-reader', title: 'Speed Reader', unlocked: false }
    ]
  });

  // Stories state
  const [stories, setStories] = useState([
    {
      id: 1,
      title: 'The Magic Forest Adventure',
      topic: 'Magic and friendship',
      age: 8,
      preview: 'Emma discovered a hidden door behind the old oak tree that led to a magical forest filled with talking animals and glowing flowers...',
      englishText: 'Emma discovered a hidden door behind the old oak tree that led to a magical forest filled with talking animals and glowing flowers. She met a wise owl named Oliver who taught her about friendship and courage. Together, they helped a lost bunny find its way home through the enchanted woods.',
      hebrewTranslation: 'אמה גילתה דלת נסתרת מאחורי עץ האלון הישן שהובילה ליער קסום מלא בחיות מדברות ופרחים זוהרים. היא פגשה ינשוף חכם בשם אוליבר שלימד אותה על חברות ואומץ. יחד, הם עזרו לארנב אבוד למצוא את דרכו הביתה דרך היער הקסום.',
      wordCount: 58,
      estimatedReadTime: 1,
      difficulty: 'easy',
      xpReward: 25,
      isRead: true,
      readProgress: 1.0,
      wordTranslations: {
        'magical': 'קסום',
        'forest': 'יער',
        'friendship': 'חברות',
        'courage': 'אומץ',
        'adventure': 'הרפתקה'
      }
    },
    {
      id: 2,
      title: 'Space Explorer Sarah',
      topic: 'Space adventure',
      age: 10,
      preview: 'Sarah built a rocket ship in her backyard and traveled to distant planets where she made friends with alien creatures...',
      englishText: 'Sarah built a rocket ship in her backyard and traveled to distant planets where she made friends with alien creatures who taught her about the stars and planets.',
      hebrewTranslation: 'שרה בנתה ספינת חלל בחצר האחורית שלה ונסעה לכוכבי לכת רחוקים שבהם התיידדה עם יצורים חייזרים שלימדו אותה על הכוכבים והכוכבי לכת.',
      wordCount: 32,
      estimatedReadTime: 1,
      difficulty: 'medium',
      xpReward: 35,
      isRead: false,
      readProgress: 0,
      wordTranslations: {
        'space': 'חלל',
        'rocket': 'רקטה',
        'planet': 'כוכב לכת',
        'alien': 'חייזר',
        'stars': 'כוכבים'
      }
    }
  ]);

  const [currentStory, setCurrentStory] = useState(null);
  const [currentWords, setCurrentWords] = useState([]);

  useEffect(() => {
    // Mobile detection using Wroblewski's best practices
    const detectMobile = () => {
      const userAgent = navigator.userAgent || navigator.vendor || window.opera;
      const screenWidth = window.innerWidth;
      const hasTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;

      // Primary: Screen width (mobile-first breakpoint)
      const isMobileWidth = screenWidth < 768;

      // Secondary: Touch capability
      const isTouchDevice = hasTouch;

      // Tertiary: User agent (less reliable)
      const isMobileUA = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(userAgent);

      // Mobile-first decision: prioritize smaller screens and touch
      return isMobileWidth || (isTouchDevice && screenWidth < 1024);
    };

    setIsMobile(detectMobile());

    // Listen for resize events to adapt
    const handleResize = () => {
      setIsMobile(detectMobile());
    };

    window.addEventListener('resize', handleResize);
    initializeApp();

    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const initializeApp = async () => {
    try {
      setIsLoading(true);
      setError(null);

      // Initialize services
      await configService.initialize();
      await apiService.initialize();

      // Load app configuration
      setAppConfig({
        name: configService.get('app.name', 'English Stories'),
        theme: configService.getTheme(),
        features: {
          storyGeneration: true,
          translation: true,
          storyHistory: true,
          gamification: true
        }
      });

      setIsLoading(false);
    } catch (initError) {
      console.error('App initialization failed:', initError);
      setError(`Failed to initialize application: ${initError.message}`);
      setIsLoading(false);
    }
  };

  const handleStoryGenerated = (story) => {
    // Map backend response to frontend structure
    const storyContent = story.content || '';
    const wordCount = story.word_count || story.wordCount || (storyContent ? storyContent.split(' ').length : 0);

    const newStory = {
      ...story,
      id: Date.now(),
      // Map backend 'content' field to frontend 'englishText'
      englishText: storyContent,
      // Generate title from topic if not provided
      title: story.title || `${story.topic.charAt(0).toUpperCase() + story.topic.slice(1)} Adventure`,
      // Create preview from first 100 characters
      preview: storyContent ? storyContent.substring(0, 100) + (storyContent.length > 100 ? '...' : '') : '',
      // Initialize empty translation fields
      hebrewTranslation: '',
      wordTranslations: {},
      // Set word count
      wordCount: wordCount,
      // Set calculated fields
      isRead: false,
      readProgress: 0,
      xpReward: Math.max(20, story.age * 3),
      difficulty: story.age < 8 ? 'easy' : story.age < 12 ? 'medium' : 'hard',
      estimatedReadTime: Math.ceil(wordCount / 100)
    };

    setStories(prev => [newStory, ...prev]);
    setCurrentView('home');
    setError(null);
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

    // Update player XP
    setPlayer(prev => ({
      ...prev,
      currentXP: prev.currentXP + stats.xp,
      totalXP: prev.totalXP + stats.xp,
      storiesRead: prev.storiesRead + 1,
      wordsLearned: prev.wordsLearned + stats.wordsRead
    }));

    // Return to home
    setCurrentView('home');
    setCurrentStory(null);
  };

  const handleStartLearning = (story) => {
    // Extract words for flashcard practice
    const words = Object.entries(story.wordTranslations || {}).map(([english, hebrew], index) => ({
      id: index + 1,
      english,
      hebrew,
      difficulty: 1,
      lastReviewed: null
    }));

    setCurrentWords(words);
    setCurrentView('learn');
  };

  const handleLearningComplete = (stats) => {
    // Update player with learning XP
    setPlayer(prev => ({
      ...prev,
      currentXP: prev.currentXP + stats.xpEarned,
      totalXP: prev.totalXP + stats.xpEarned,
      wordsLearned: prev.wordsLearned + stats.correct
    }));

    setCurrentView('home');
    setCurrentWords([]);
  };

  const handleError = (errorMessage) => {
    setError(errorMessage);
    setTimeout(() => setError(null), 10000);
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-50 to-purple-50 flex items-center justify-center">
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          className="text-center"
        >
          <div className="w-20 h-20 bg-gradient-to-r from-primary-500 to-primary-600 rounded-full mx-auto mb-6 flex items-center justify-center">
            <motion.div
              animate={{ rotate: 360 }}
              transition={{ duration: 2, repeat: Infinity, ease: "linear" }}
              className="text-white text-2xl"
            >
              📚
            </motion.div>
          </div>
          <h2 className="text-2xl font-bold text-gray-900 mb-2">Loading English Stories</h2>
          <p className="text-gray-600">Preparing your learning adventure...</p>
        </motion.div>
      </div>
    );
  }

  // Navigation component
  const Navigation = () => (
    <motion.nav
      initial={{ y: -50, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      className="bg-white/90 backdrop-blur-sm border-b border-gray-200 sticky top-0 z-40"
    >
      <div className="max-w-6xl mx-auto px-4 py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-4">
            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={() => setCurrentView('home')}
              className="text-2xl font-display font-bold text-primary-600"
            >
              📚 English Stories
            </motion.button>
          </div>

          <div className="flex items-center space-x-3">
            <PlayerProfile player={player} compact={true} />
          </div>
        </div>
      </div>
    </motion.nav>
  );

  // Home view
  const HomeView = () => (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-8">
      {/* Hero Section */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="text-center mb-12"
      >
        <h1 className="text-4xl md:text-5xl font-display font-bold text-gray-900 mb-4">
          Welcome back, {player.name}! 🌟
        </h1>
        <p className="text-xl text-gray-600 mb-8">
          Ready for your next learning adventure?
        </p>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
        >
          <Button
            onClick={() => setCurrentView('create')}
            size="xl"
            className="text-lg px-8 py-4"
          >
            🚀 Create New Story
          </Button>
        </motion.div>
      </motion.div>

      {/* Player Stats */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.3 }}
      >
        <PlayerProfile player={player} />
      </motion.div>

      {/* Stories Grid */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.4 }}
        className="space-y-6"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-2xl font-bold text-gray-900">Your Stories</h2>
          <Button
            variant="outline"
            onClick={() => setCurrentView('create')}
          >
            + Add Story
          </Button>
        </div>

        <StoryGrid
          stories={stories}
          onRead={handleStoryRead}
          onStartLearning={handleStartLearning}
          loading={false}
        />
      </motion.div>
    </div>
  );

  // Mobile-first: Render mobile version for mobile devices
  if (isMobile) {
    return <MobileApp />;
  }

  // Desktop version (original)
  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-purple-50">
      {/* Mobile Switch Button for Testing */}
      <button
        onClick={() => setIsMobile(true)}
        className="fixed top-4 left-4 z-50 bg-primary-500 text-white px-3 py-2 rounded-lg text-sm"
      >
        📱 Switch to Mobile
      </button>

      {/* Global Error Display */}
      <AnimatePresence>
        {error && (
          <motion.div
            initial={{ opacity: 0, y: -50 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -50 }}
            className="fixed top-4 right-4 z-50 bg-red-500 text-white px-6 py-4 rounded-2xl shadow-lg max-w-md"
          >
            <div className="flex items-center space-x-3">
              <span>⚠️</span>
              <span>{error}</span>
              <button
                onClick={() => setError(null)}
                className="ml-auto text-white hover:text-gray-200"
              >
                ✕
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Navigation */}
      {currentView !== 'read' && currentView !== 'learn' && <Navigation />}

      {/* Main Content */}
      <AnimatePresence mode="wait">
        {currentView === 'home' && (
          <motion.div
            key="home"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <HomeView />
          </motion.div>
        )}

        {currentView === 'create' && (
          <motion.div
            key="create"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            className="max-w-4xl mx-auto px-4 py-8"
          >
            <div className="mb-6">
              <Button
                variant="ghost"
                onClick={() => setCurrentView('home')}
              >
                ← Back to Stories
              </Button>
            </div>
            <Card className="bg-white shadow-xl">
              <CardHeader>
                <CardTitle className="text-center text-2xl">Create Your Story ✨</CardTitle>
              </CardHeader>
              <CardContent>
                <StoryGenerator
                  onStoryGenerated={handleStoryGenerated}
                  onError={handleError}
                />
              </CardContent>
            </Card>
          </motion.div>
        )}

        {currentView === 'read' && currentStory && (
          <motion.div
            key="read"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <StoryReader
              story={currentStory}
              onComplete={handleStoryComplete}
              onClose={() => setCurrentView('home')}
            />
          </motion.div>
        )}

        {currentView === 'learn' && currentWords.length > 0 && (
          <motion.div
            key="learn"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <FlashcardMode
              words={currentWords}
              onComplete={handleLearningComplete}
              onClose={() => setCurrentView('home')}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default App;