/**
 * StoryboardReader Component - Visual scene-based story reading for kids 7-15
 * Displays stories as interactive storyboards with illustrations and word translation
 */

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Card, CardContent } from '../ui/Card';
import { Button } from '../ui/Button';
import { XPBadge, AchievementBadge } from '../ui/Badge';
import { ReadingProgress } from '../ui/Progress';

const StoryboardReader = ({
  story,
  onComplete,
  onWordClick,
  onClose
}) => {
  const [currentScene, setCurrentScene] = useState(0);
  const [completedScenes, setCompletedScenes] = useState(new Set());
  const [showAchievement, setShowAchievement] = useState(false);
  const [fontSize, setFontSize] = useState('lg'); // Larger default for kids
  const [highlightedWord, setHighlightedWord] = useState(null);
  const [autoAdvance, setAutoAdvance] = useState(false);
  const [isReading, setIsReading] = useState(false);

  // Extract scenes from story data
  const scenes = story?.scenes || [];
  const totalScenes = scenes.length;
  const hasScenes = totalScenes > 0;

  // Calculate progress
  const progress = hasScenes ? ((completedScenes.size / totalScenes) * 100) : 0;
  const wordsRead = hasScenes ?
    scenes.slice(0, Math.max(...Array.from(completedScenes), currentScene) + 1)
      .reduce((total, scene) => total + (scene.text?.split(' ').length || 0), 0) : 0;

  useEffect(() => {
    if (progress >= 100 && totalScenes > 0) {
      setShowAchievement(true);
      setTimeout(() => {
        onComplete && onComplete(story, {
          xp: story.xpReward || totalScenes * 10,
          wordsRead,
          scenesCompleted: completedScenes.size
        });
      }, 2000);
    }
  }, [progress, story, onComplete, wordsRead, completedScenes.size, totalScenes]);

  // Mark scene as read when user spends time on it
  useEffect(() => {
    if (!isReading) return;

    const timer = setTimeout(() => {
      setCompletedScenes(prev => new Set([...prev, currentScene]));
    }, 3000); // Mark as read after 3 seconds

    return () => clearTimeout(timer);
  }, [currentScene, isReading]);

  // Auto-advance through scenes if enabled
  useEffect(() => {
    if (!autoAdvance || !isReading) return;

    const timer = setTimeout(() => {
      if (currentScene < totalScenes - 1) {
        setCurrentScene(prev => prev + 1);
      }
    }, 8000); // 8 seconds per scene

    return () => clearTimeout(timer);
  }, [currentScene, autoAdvance, isReading, totalScenes]);

  const handleWordClick = (word, translation) => {
    setHighlightedWord(word);
    onWordClick && onWordClick(word, translation);

    // Remove highlight after 2 seconds
    setTimeout(() => {
      setHighlightedWord(null);
    }, 2000);
  };

  const formatTextWithClickableWords = (text, vocabularyWords = []) => {
    if (!text || typeof text !== 'string') {
      return (
        <div className="text-center text-gray-500 py-8">
          <div className="text-2xl mb-2">📖</div>
          <p>Scene content is loading...</p>
        </div>
      );
    }

    return text.split(' ').map((word, index) => {
      const cleanWord = word.replace(/[.,!?;:]/g, '').toLowerCase();
      const isVocabularyWord = vocabularyWords.includes(cleanWord);
      const isHighlighted = highlightedWord === cleanWord;

      return (
        <span
          key={index}
          className={`
            ${isVocabularyWord ?
              'cursor-pointer hover:bg-yellow-200 hover:rounded-lg px-1 py-0.5 transition-all duration-200 hover:scale-105' :
              ''
            }
            ${isHighlighted ? 'bg-yellow-300 rounded-lg px-1 py-0.5 font-semibold' : ''}
          `}
          onClick={() => isVocabularyWord && handleWordClick(cleanWord, `Hebrew: ${cleanWord}`)}
          title={isVocabularyWord ? `Click to translate "${cleanWord}" to Hebrew` : ''}
        >
          {word}{' '}
        </span>
      );
    });
  };

  const nextScene = () => {
    if (currentScene < totalScenes - 1) {
      setCurrentScene(prev => prev + 1);
      setCompletedScenes(prev => new Set([...prev, currentScene]));
    }
  };

  const previousScene = () => {
    if (currentScene > 0) {
      setCurrentScene(prev => prev - 1);
    }
  };

  const goToScene = (sceneIndex) => {
    setCurrentScene(sceneIndex);
  };

  const fontSizes = {
    sm: 'text-base',
    md: 'text-lg',
    lg: 'text-xl',
    xl: 'text-2xl'
  };

  // Fallback for stories without scenes (legacy support)
  if (!hasScenes) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-purple-50 to-blue-50">
        <div className="max-w-4xl mx-auto px-4 py-8">
          <Card className="bg-white shadow-xl rounded-3xl overflow-hidden">
            <CardContent className="p-8">
              <div className="text-center">
                <div className="text-6xl mb-4">📚</div>
                <h2 className="text-2xl font-bold text-gray-900 mb-4">
                  Classic Story Format
                </h2>
                <p className="text-gray-600 mb-6">
                  This story doesn't have visual scenes yet. You can still read it in our enhanced reader!
                </p>
                <Button
                  onClick={onClose}
                  className="bg-gradient-to-r from-purple-500 to-blue-500 text-white"
                >
                  Back to Stories
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  const currentSceneData = scenes[currentScene];

  return (
    <div className="min-h-screen bg-gradient-to-b from-purple-50 to-blue-50">
      {/* Header */}
      <div className="sticky top-0 z-20 bg-white/90 backdrop-blur-sm border-b border-gray-200 safe-area-pt">
        <div className="max-w-6xl mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-4">
              <Button
                variant="ghost"
                onClick={onClose}
                className="text-gray-600 hover:text-gray-900 touch-target"
              >
                ← Back
              </Button>
              <div>
                <h1 className="text-xl font-bold text-gray-900">
                  {story?.title || `${story?.topic} Adventure`}
                </h1>
                <p className="text-sm text-gray-600">
                  Scene {currentScene + 1} of {totalScenes} • Age {story?.age} • {story?.topic}
                </p>
              </div>
            </div>

            <div className="flex items-center space-x-4">
              {/* Font Size Controls */}
              <div className="hidden sm:flex items-center space-x-1 bg-gray-100 rounded-lg p-1">
                {['sm', 'md', 'lg', 'xl'].map((size) => (
                  <button
                    key={size}
                    onClick={() => setFontSize(size)}
                    className={`touch-target px-3 py-2 text-xs rounded transition-colors ${
                      fontSize === size
                        ? 'bg-white text-gray-900 shadow-sm'
                        : 'text-gray-600 hover:text-gray-900'
                    }`}
                  >
                    A{size === 'xl' ? 'A' : size === 'lg' ? 'a' : ''}
                  </button>
                ))}
              </div>

              <XPBadge xp={story?.xpReward || totalScenes * 10} />
            </div>
          </div>

          {/* Progress Bar */}
          <div className="mt-4">
            <ReadingProgress
              wordsRead={wordsRead}
              totalWords={story?.wordCount || scenes.reduce((total, scene) =>
                total + (scene.text?.split(' ').length || 0), 0
              )}
            />
          </div>

          {/* Scene Navigation */}
          <div className="mt-4 flex items-center justify-center space-x-2">
            {scenes.map((_, index) => (
              <button
                key={index}
                onClick={() => goToScene(index)}
                className={`touch-target w-3 h-3 rounded-full transition-all duration-200 ${
                  index === currentScene
                    ? 'bg-purple-500 scale-125'
                    : completedScenes.has(index)
                    ? 'bg-green-400'
                    : 'bg-gray-300'
                }`}
                title={`Go to scene ${index + 1}`}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Main Story Content */}
      <div className="max-w-6xl mx-auto px-4 py-8">
        <AnimatePresence mode="wait">
          <motion.div
            key={currentScene}
            initial={{ opacity: 0, x: 50 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -50 }}
            transition={{ duration: 0.3 }}
            className="grid lg:grid-cols-2 gap-8 items-start"
          >
            {/* Illustration Panel */}
            <Card className="bg-gradient-to-br from-yellow-50 to-orange-50 shadow-xl rounded-3xl overflow-hidden h-96 lg:h-[500px]">
              <CardContent className="p-0 h-full">
                <div className="h-full flex items-center justify-center bg-gradient-to-br from-yellow-100 to-orange-100 relative">
                  {currentSceneData?.illustration_url ? (
                    <img
                      src={currentSceneData.illustration_url}
                      alt={`Scene ${currentScene + 1} illustration`}
                      className="w-full h-full object-cover"
                      onError={(e) => {
                        e.target.style.display = 'none';
                        e.target.nextSibling.style.display = 'flex';
                      }}
                    />
                  ) : null}

                  {/* Fallback illustration placeholder */}
                  <div className="flex flex-col items-center justify-center text-center p-8">
                    <div className="text-6xl mb-4">🎨</div>
                    <h3 className="text-lg font-semibold text-gray-700 mb-2">
                      Scene {currentScene + 1}
                    </h3>
                    {currentSceneData?.visual_description && (
                      <p className="text-sm text-gray-600 italic">
                        {currentSceneData.visual_description}
                      </p>
                    )}
                  </div>

                  {/* Scene number badge */}
                  <div className="absolute top-4 left-4 bg-white/90 backdrop-blur-sm rounded-full w-10 h-10 flex items-center justify-center font-bold text-purple-600 shadow-lg">
                    {currentScene + 1}
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Text Panel */}
            <div className="space-y-6">
              <Card className="bg-white shadow-xl rounded-3xl overflow-hidden">
                <CardContent className="p-8">
                  <div
                    className={`reading-text ${fontSizes[fontSize]} leading-relaxed text-gray-800`}
                    onMouseEnter={() => setIsReading(true)}
                    onMouseLeave={() => setIsReading(false)}
                    onTouchStart={() => setIsReading(true)}
                  >
                    {formatTextWithClickableWords(
                      currentSceneData?.text || '',
                      currentSceneData?.key_vocabulary || []
                    )}
                  </div>

                  {/* Vocabulary highlights */}
                  {currentSceneData?.key_vocabulary?.length > 0 && (
                    <div className="mt-6 pt-6 border-t border-gray-100">
                      <h4 className="text-sm font-semibold text-gray-600 mb-3">
                        💡 Key Words (click to translate):
                      </h4>
                      <div className="flex flex-wrap gap-2">
                        {currentSceneData.key_vocabulary.map((word, index) => (
                          <button
                            key={index}
                            onClick={() => handleWordClick(word, `Hebrew: ${word}`)}
                            className="px-3 py-1 bg-yellow-100 hover:bg-yellow-200 rounded-full text-sm font-medium text-gray-700 transition-colors touch-target"
                          >
                            {word}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Navigation Controls */}
              <div className="flex items-center justify-between">
                <Button
                  onClick={previousScene}
                  disabled={currentScene === 0}
                  variant="outline"
                  className="touch-target-lg disabled:opacity-50"
                >
                  ← Previous
                </Button>

                <div className="flex items-center space-x-4">
                  <button
                    onClick={() => setAutoAdvance(!autoAdvance)}
                    className={`touch-target px-4 py-2 rounded-lg transition-colors ${
                      autoAdvance
                        ? 'bg-purple-100 text-purple-700'
                        : 'bg-gray-100 text-gray-600'
                    }`}
                    title="Auto-advance through scenes"
                  >
                    {autoAdvance ? '⏸️ Stop' : '▶️ Auto'}
                  </button>
                </div>

                <Button
                  onClick={nextScene}
                  disabled={currentScene === totalScenes - 1}
                  className="touch-target-lg bg-gradient-to-r from-purple-500 to-blue-500 text-white disabled:opacity-50"
                >
                  Next →
                </Button>
              </div>
            </div>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Achievement Popup */}
      <AnimatePresence>
        {showAchievement && (
          <motion.div
            initial={{ opacity: 0, scale: 0.5 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.5 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 safe-area-pt safe-area-pb"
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
                Amazing job reading all {totalScenes} scenes of "{story?.title || story?.topic}"!
                You've earned XP and unlocked achievements.
              </p>

              <div className="space-y-4">
                <XPBadge xp={story?.xpReward || totalScenes * 10} size="lg" animated unlocked />
                <AchievementBadge
                  title="Visual Story Master"
                  unlocked={true}
                  className="text-base"
                />
              </div>

              <div className="mt-6 grid grid-cols-3 gap-4 text-sm">
                <div className="bg-blue-50 rounded-lg p-3">
                  <div className="font-semibold text-blue-900">{wordsRead}</div>
                  <div className="text-blue-700">Words</div>
                </div>
                <div className="bg-green-50 rounded-lg p-3">
                  <div className="font-semibold text-green-900">{totalScenes}</div>
                  <div className="text-green-700">Scenes</div>
                </div>
                <div className="bg-purple-50 rounded-lg p-3">
                  <div className="font-semibold text-purple-900">
                    {currentSceneData?.key_vocabulary?.length || 0}
                  </div>
                  <div className="text-purple-700">New Words</div>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Mobile Reading Tips */}
      <div className="lg:hidden fixed bottom-4 left-4 right-4 z-10">
        <Card className="bg-white/90 backdrop-blur-sm">
          <CardContent className="p-4 text-center">
            <p className="text-xs text-gray-600">
              💡 Tap yellow words to translate • Swipe or use arrows to navigate scenes
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default StoryboardReader;