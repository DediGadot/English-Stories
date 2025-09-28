/**
 * StoryReader Component - Enhanced reading experience with gamification
 */

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/Card';
import { Button } from '../ui/Button';
import { XPBadge, AchievementBadge } from '../ui/Badge';
import { ReadingProgress } from '../ui/Progress';

const StoryReader = ({
  story,
  onComplete,
  onWordClick,
  onClose
}) => {
  const [currentProgress, setCurrentProgress] = useState(0);
  const [wordsRead, setWordsRead] = useState(0);
  const [showAchievement, setShowAchievement] = useState(false);
  const [fontSize, setFontSize] = useState('md');
  const [highlightedWord, setHighlightedWord] = useState(null);

  useEffect(() => {
    if (currentProgress >= 100) {
      setShowAchievement(true);
      setTimeout(() => {
        onComplete && onComplete(story, { xp: story.xpReward, wordsRead });
      }, 2000);
    }
  }, [currentProgress, story, onComplete, wordsRead]);

  const handleScroll = (e) => {
    const element = e.target;
    const scrollTop = element.scrollTop;
    const scrollHeight = element.scrollHeight - element.clientHeight;
    const progress = Math.min((scrollTop / scrollHeight) * 100, 100);

    setCurrentProgress(progress);
    setWordsRead(Math.floor(((story?.wordCount || 0) * progress) / 100));
  };

  const handleWordClick = (word, translation) => {
    setHighlightedWord(word);
    onWordClick && onWordClick(word, translation);

    // Remove highlight after 2 seconds
    setTimeout(() => {
      setHighlightedWord(null);
    }, 2000);
  };

  const formatTextWithClickableWords = (text, translations = {}) => {
    if (!text || typeof text !== 'string') {
      return (
        <div className="text-center text-gray-500 py-8">
          <div className="text-2xl mb-2">📖</div>
          <p>Story content is loading...</p>
          <p className="text-sm mt-2">If this persists, please try creating a new story.</p>
        </div>
      );
    }

    return text.split(' ').map((word, index) => {
      const cleanWord = word.replace(/[.,!?;:]/g, '').toLowerCase();
      const hasTranslation = translations[cleanWord];
      const isHighlighted = highlightedWord === cleanWord;

      return (
        <span
          key={index}
          className={`
            ${hasTranslation ? 'cursor-pointer hover:bg-yellow-100 hover:rounded px-1 transition-colors' : ''}
            ${isHighlighted ? 'bg-yellow-200 rounded px-1' : ''}
          `}
          onClick={() => hasTranslation && handleWordClick(cleanWord, translations[cleanWord])}
          title={hasTranslation ? `Click to see Hebrew translation` : ''}
        >
          {word}{' '}
        </span>
      );
    });
  };

  const fontSizes = {
    sm: 'text-sm',
    md: 'text-base',
    lg: 'text-lg',
    xl: 'text-xl'
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-blue-50 to-white">
      {/* Header */}
      <div className="sticky top-0 z-10 bg-white/90 backdrop-blur-sm border-b border-gray-200">
        <div className="max-w-4xl mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-4">
              <Button
                variant="ghost"
                onClick={onClose}
                className="text-gray-600 hover:text-gray-900"
              >
                ← Back
              </Button>
              <div>
                <h1 className="text-xl font-bold text-gray-900">{story?.title || 'Untitled Story'}</h1>
                <p className="text-sm text-gray-600">Age {story?.age || '-'} • {story?.topic || 'General'}</p>
              </div>
            </div>

            <div className="flex items-center space-x-4">
              {/* Font Size Controls */}
              <div className="flex items-center space-x-1 bg-gray-100 rounded-lg p-1">
                {['sm', 'md', 'lg', 'xl'].map((size) => (
                  <button
                    key={size}
                    onClick={() => setFontSize(size)}
                    className={`px-2 py-1 text-xs rounded transition-colors ${
                      fontSize === size
                        ? 'bg-white text-gray-900 shadow-sm'
                        : 'text-gray-600 hover:text-gray-900'
                    }`}
                  >
                    A{size === 'xl' ? 'A' : size === 'lg' ? 'a' : ''}
                  </button>
                ))}
              </div>

              <XPBadge xp={story?.xpReward || 0} />
            </div>
          </div>

          {/* Progress Bar */}
          <div className="mt-4">
            <ReadingProgress
              wordsRead={wordsRead}
              totalWords={story?.wordCount || 0}
            />
          </div>
        </div>
      </div>

      {/* Story Content */}
      <div className="max-w-4xl mx-auto px-4 py-8">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-8"
        >
          {/* English Story */}
          <Card className="bg-white shadow-lg">
            <CardHeader>
              <CardTitle className="flex items-center space-x-2">
                <span>🇺🇸</span>
                <span>English Story</span>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div
                className={`reading-text ${fontSizes[fontSize]} leading-relaxed text-gray-800 max-h-96 overflow-y-auto`}
                onScroll={handleScroll}
                style={{ scrollBehavior: 'smooth' }}
              >
                {formatTextWithClickableWords(
                  story?.englishText || story?.content,
                  story?.wordTranslations
                )}
              </div>
            </CardContent>
          </Card>

          {/* Hebrew Translation */}
          {story?.hebrewTranslation && (
            <Card className="bg-gradient-to-r from-yellow-50 to-orange-50 shadow-lg">
              <CardHeader>
                <CardTitle className="flex items-center space-x-2">
                  <span>🇮🇱</span>
                  <span>Hebrew Translation</span>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div
                  className={`font-reading ${fontSizes[fontSize]} leading-relaxed text-gray-800 text-right`}
                  dir="rtl"
                >
                  {story?.hebrewTranslation}
                </div>
              </CardContent>
            </Card>
          )}
        </motion.div>
      </div>

      {/* Achievement Popup */}
      <AnimatePresence>
        {showAchievement && (
          <motion.div
            initial={{ opacity: 0, scale: 0.5 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.5 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50"
          >
            <motion.div
              initial={{ y: 50 }}
              animate={{ y: 0 }}
              className="bg-white rounded-3xl p-8 max-w-md mx-4 text-center shadow-2xl"
            >
              <div className="text-6xl mb-4">🎉</div>
              <h2 className="text-2xl font-bold text-gray-900 mb-2">
                Story Complete!
              </h2>
              <p className="text-gray-600 mb-6">
                Great job reading "{story?.title || 'the story'}"! You've earned some XP points.
              </p>

              <div className="space-y-4">
                <XPBadge xp={story?.xpReward || 0} size="lg" animated unlocked />
                <AchievementBadge
                  title="Story Reader"
                  unlocked={true}
                  className="text-base"
                />
              </div>

              <div className="mt-6 grid grid-cols-2 gap-4 text-sm">
                <div className="bg-blue-50 rounded-lg p-3">
                  <div className="font-semibold text-blue-900">{wordsRead}</div>
                  <div className="text-blue-700">Words Read</div>
                </div>
                <div className="bg-green-50 rounded-lg p-3">
                  <div className="font-semibold text-green-900">{story?.estimatedReadTime || 1}</div>
                  <div className="text-green-700">Minutes</div>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Reading Tips Sidebar (for larger screens) */}
      <div className="hidden lg:block fixed right-4 top-1/2 transform -translate-y-1/2 w-64">
        <Card className="bg-white/90 backdrop-blur-sm">
          <CardHeader>
            <CardTitle className="text-sm">💡 Reading Tips</CardTitle>
          </CardHeader>
          <CardContent className="text-xs space-y-2">
            <p>• Click on highlighted words to see Hebrew translations</p>
            <p>• Scroll down to track your reading progress</p>
            <p>• Adjust font size using the controls above</p>
            <p>• Take your time and enjoy the story!</p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default StoryReader;