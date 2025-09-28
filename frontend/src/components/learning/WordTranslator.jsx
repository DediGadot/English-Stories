/**
 * Enhanced WordTranslator Component - Gamified word translation for kids 7-15
 * Provides engaging Hebrew translations with XP rewards and educational content
 */

import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/Card';
import { Button } from '../ui/Button';
import { XPBadge } from '../ui/Badge';

const WordTranslator = ({
  word,
  translation,
  context = '',
  position,
  isVisible,
  onClose,
  onRetry,
  onWordLearned,
  isLoading = false,
  error = null,
  scene = null
}) => {
  const popupRef = useRef(null);
  const [adjustedPosition, setAdjustedPosition] = useState(position);
  const [showDetails, setShowDetails] = useState(false);
  const [hasEarnedXP, setHasEarnedXP] = useState(false);
  const [showCelebration, setShowCelebration] = useState(false);
  const [pronunciationPlaying, setPronunciationPlaying] = useState(false);

  // Sample educational content (in a real app, this would come from an API)
  const getWordDetails = (word) => {
    const wordData = {
      // Common kids' words with Hebrew translations and details
      cat: {
        hebrew: 'חתול',
        pronunciation: 'ha-TOOL',
        difficulty: 'easy',
        category: 'animals',
        example: 'The cat is sleeping on the sofa.',
        hebrewExample: 'החתול ישן על הספה',
        funFact: 'Cats sleep 12-16 hours a day!'
      },
      dog: {
        hebrew: 'כלב',
        pronunciation: 'KEH-lev',
        difficulty: 'easy',
        category: 'animals',
        example: 'My dog loves to play fetch.',
        hebrewExample: 'הכלב שלי אוהב לשחק תופסת',
        funFact: 'Dogs can learn over 100 words!'
      },
      house: {
        hebrew: 'בית',
        pronunciation: 'BAH-yit',
        difficulty: 'easy',
        category: 'places',
        example: 'We live in a big house.',
        hebrewExample: 'אנחנו גרים בבית גדול',
        funFact: 'The word "בית" is also used in "בית ספר" (school)!'
      },
      friend: {
        hebrew: 'חבר',
        pronunciation: 'ha-VER',
        difficulty: 'medium',
        category: 'people',
        example: 'She is my best friend.',
        hebrewExample: 'היא החברה הכי טובה שלי',
        funFact: 'In Hebrew, "חבר" is for male friends and "חברה" for female friends!'
      }
    };

    return wordData[word.toLowerCase()] || {
      hebrew: translation || 'לא ידוע',
      pronunciation: 'Unknown',
      difficulty: 'unknown',
      category: 'general',
      example: `I learned the word "${word}" today.`,
      hebrewExample: `למדתי את המילה "${word}" היום`,
      funFact: `Keep learning new words to improve your Hebrew!`
    };
  };

  const wordDetails = getWordDetails(word);
  const xpReward = wordDetails.difficulty === 'easy' ? 5 : wordDetails.difficulty === 'medium' ? 10 : 15;

  // Position adjustment for mobile and desktop
  useEffect(() => {
    if (!isVisible || !position || !popupRef.current) return;

    const popup = popupRef.current;
    const rect = popup.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;

    let newX = position.x;
    let newY = position.y;

    // Mobile-first positioning
    if (viewportWidth < 768) {
      // On mobile, center horizontally and show above/below based on space
      newX = viewportWidth / 2;
      newY = position.y < viewportHeight / 2 ? position.y + 40 : position.y - rect.height - 20;
    } else {
      // Desktop positioning
      if (newX + rect.width / 2 > viewportWidth - 20) {
        newX = viewportWidth - rect.width - 20;
      } else if (newX - rect.width / 2 < 20) {
        newX = rect.width / 2 + 20;
      }

      if (newY - rect.height - 10 < 20) {
        newY = position.y + 30;
      } else {
        newY = newY - rect.height - 10;
      }
    }

    setAdjustedPosition({ x: newX, y: newY });
  }, [isVisible, position]);

  // Handle keyboard and outside clicks
  useEffect(() => {
    if (!isVisible) return;

    const handleEscape = (event) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    const handleClickOutside = (event) => {
      if (popupRef.current && !popupRef.current.contains(event.target)) {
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

  // Award XP when word is learned
  const handleLearnWord = () => {
    if (!hasEarnedXP) {
      setHasEarnedXP(true);
      setShowCelebration(true);

      if (onWordLearned) {
        onWordLearned(word, wordDetails, xpReward);
      }

      // Hide celebration after animation
      setTimeout(() => {
        setShowCelebration(false);
      }, 2000);
    }
  };

  // Text-to-speech for pronunciation (if available)
  const playPronunciation = () => {
    if ('speechSynthesis' in window && wordDetails.hebrew) {
      setPronunciationPlaying(true);
      const utterance = new SpeechSynthesisUtterance(wordDetails.hebrew);
      utterance.lang = 'he-IL';
      utterance.rate = 0.8;
      utterance.onend = () => setPronunciationPlaying(false);
      speechSynthesis.speak(utterance);
    }
  };

  if (!isVisible || !word) {
    return null;
  }

  const popupStyle = adjustedPosition ? {
    left: `${adjustedPosition.x}px`,
    top: `${adjustedPosition.y}px`,
    transform: window.innerWidth < 768 ? 'translateX(-50%)' : 'translateX(-50%)'
  } : {};

  const difficultyColors = {
    easy: 'bg-green-100 text-green-800',
    medium: 'bg-yellow-100 text-yellow-800',
    hard: 'bg-red-100 text-red-800',
    unknown: 'bg-gray-100 text-gray-800'
  };

  const categoryEmojis = {
    animals: '🐾',
    people: '👥',
    places: '🏠',
    objects: '📦',
    actions: '⚡',
    general: '📚'
  };

  return (
    <>
      {/* Mobile backdrop */}
      <div className="fixed inset-0 z-40 bg-black/20 backdrop-blur-sm md:hidden" onClick={onClose} />

      {/* Main popup */}
      <motion.div
        ref={popupRef}
        initial={{ opacity: 0, scale: 0.8, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.8, y: 20 }}
        transition={{ duration: 0.2, ease: 'easeOut' }}
        className="fixed z-50 w-80 md:w-96"
        style={popupStyle}
        role="dialog"
        aria-modal="true"
        aria-labelledby="translator-title"
      >
        <Card className="bg-white shadow-2xl rounded-3xl overflow-hidden border-2 border-purple-200">
          <CardHeader className="bg-gradient-to-r from-purple-500 to-blue-500 text-white p-4">
            <div className="flex items-center justify-between">
              <CardTitle className="text-lg font-bold flex items-center">
                <span className="mr-2">{categoryEmojis[wordDetails.category] || '📚'}</span>
                Word Translator
              </CardTitle>
              <Button
                variant="ghost"
                onClick={onClose}
                className="text-white hover:bg-white/20 w-8 h-8 p-0 rounded-full"
                aria-label="Close translator"
              >
                ✕
              </Button>
            </div>
          </CardHeader>

          <CardContent className="p-6 space-y-4">
            {isLoading ? (
              <div className="text-center py-8">
                <div className="animate-spin text-4xl mb-4">🔄</div>
                <p className="text-gray-600">Looking up translation...</p>
              </div>
            ) : error ? (
              <div className="text-center py-4">
                <div className="text-4xl mb-2">😅</div>
                <p className="text-gray-600 mb-4">Oops! Couldn't translate this word.</p>
                {onRetry && (
                  <Button onClick={onRetry} className="bg-blue-500 text-white">
                    Try Again
                  </Button>
                )}
              </div>
            ) : (
              <>
                {/* Word display */}
                <div className="text-center">
                  <div className="text-2xl font-bold text-gray-900 mb-2">{word}</div>
                  <span className={`inline-block px-3 py-1 rounded-full text-sm font-medium ${difficultyColors[wordDetails.difficulty]}`}>
                    {wordDetails.difficulty === 'unknown' ? 'New Word' : `${wordDetails.difficulty} level`}
                  </span>
                </div>

                {/* Hebrew translation */}
                <div className="bg-gradient-to-r from-yellow-50 to-orange-50 rounded-2xl p-4 text-center">
                  <div className="text-sm text-gray-600 mb-1">Hebrew Translation</div>
                  <div className="text-3xl font-bold text-gray-900 mb-2" dir="rtl" lang="he">
                    {wordDetails.hebrew}
                  </div>
                  <div className="flex items-center justify-center space-x-2">
                    <span className="text-sm text-gray-600">{wordDetails.pronunciation}</span>
                    <Button
                      onClick={playPronunciation}
                      disabled={pronunciationPlaying}
                      className="bg-blue-100 hover:bg-blue-200 text-blue-700 w-8 h-8 p-0 rounded-full"
                      title="Play pronunciation"
                    >
                      {pronunciationPlaying ? '🔊' : '🔈'}
                    </Button>
                  </div>
                </div>

                {/* Context from scene */}
                {context && (
                  <div className="bg-blue-50 rounded-lg p-3">
                    <div className="text-xs text-blue-600 font-medium mb-1">From this story:</div>
                    <div className="text-sm text-blue-800 italic">"{context}"</div>
                  </div>
                )}

                {/* Action buttons */}
                <div className="flex space-x-2">
                  <Button
                    onClick={() => setShowDetails(!showDetails)}
                    variant="outline"
                    className="flex-1"
                  >
                    {showDetails ? 'Hide' : 'Show'} Details
                  </Button>
                  <Button
                    onClick={handleLearnWord}
                    disabled={hasEarnedXP}
                    className={`flex-1 ${hasEarnedXP ? 'bg-green-500' : 'bg-purple-500'} text-white`}
                  >
                    {hasEarnedXP ? '✓ Learned!' : `Learn (+${xpReward} XP)`}
                  </Button>
                </div>

                {/* Detailed information */}
                <AnimatePresence>
                  {showDetails && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      className="space-y-3 border-t border-gray-100 pt-4"
                    >
                      {/* Example usage */}
                      <div>
                        <div className="text-sm font-medium text-gray-700 mb-1">Example:</div>
                        <div className="text-sm text-gray-600 italic mb-1">"{wordDetails.example}"</div>
                        <div className="text-sm text-gray-600 italic" dir="rtl" lang="he">
                          "{wordDetails.hebrewExample}"
                        </div>
                      </div>

                      {/* Fun fact */}
                      <div className="bg-yellow-50 rounded-lg p-3">
                        <div className="text-sm font-medium text-yellow-800 mb-1 flex items-center">
                          <span className="mr-1">💡</span>
                          Fun Fact:
                        </div>
                        <div className="text-sm text-yellow-700">{wordDetails.funFact}</div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </>
            )}
          </CardContent>
        </Card>

        {/* XP celebration */}
        <AnimatePresence>
          {showCelebration && (
            <motion.div
              initial={{ opacity: 0, scale: 0.5, y: -20 }}
              animate={{ opacity: 1, scale: 1, y: -40 }}
              exit={{ opacity: 0, scale: 0.5, y: -60 }}
              className="absolute -top-12 left-1/2 transform -translate-x-1/2"
            >
              <div className="bg-green-500 text-white px-4 py-2 rounded-full shadow-lg flex items-center space-x-2">
                <span>🎉</span>
                <XPBadge xp={xpReward} size="sm" unlocked animated />
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Arrow pointer (desktop only) */}
        <div className="hidden md:block absolute -bottom-2 left-1/2 transform -translate-x-1/2 w-4 h-4 bg-white border-b-2 border-r-2 border-purple-200 rotate-45"></div>
      </motion.div>
    </>
  );
};

export default WordTranslator;