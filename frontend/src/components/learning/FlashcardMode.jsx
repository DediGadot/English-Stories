/**
 * FlashcardMode Component - Spaced repetition learning with gamification
 */

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Card, CardContent } from '../ui/Card';
import { Button } from '../ui/Button';
import { XPBadge, StreakBadge } from '../ui/Badge';
import { Progress } from '../ui/Progress';

const FlashcardMode = ({
  words = [
    { id: 1, english: 'adventure', hebrew: 'הרפתקה', difficulty: 1, lastReviewed: null },
    { id: 2, english: 'forest', hebrew: 'יער', difficulty: 1, lastReviewed: null },
    { id: 3, english: 'magical', hebrew: 'קסום', difficulty: 2, lastReviewed: null },
    { id: 4, english: 'friendship', hebrew: 'חברות', difficulty: 2, lastReviewed: null },
    { id: 5, english: 'brave', hebrew: 'אמיץ', difficulty: 1, lastReviewed: null }
  ],
  onComplete,
  onClose
}) => {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [sessionStats, setSessionStats] = useState({
    correct: 0,
    incorrect: 0,
    streak: 0,
    maxStreak: 0,
    xpEarned: 0
  });
  const [completedWords, setCompletedWords] = useState(new Set());
  const [showResult, setShowResult] = useState(false);

  const currentWord = words[currentIndex];
  const progress = ((currentIndex + (showResult ? 1 : 0)) / words.length) * 100;

  // Spaced repetition algorithm - simplified version
  const calculateNextReview = (difficulty, wasCorrect) => {
    const baseInterval = wasCorrect ? difficulty * 2 : 1;
    return Date.now() + (baseInterval * 24 * 60 * 60 * 1000); // days in milliseconds
  };

  const handleAnswer = (wasCorrect) => {
    const xpGain = wasCorrect ? currentWord.difficulty * 10 : 5;

    setSessionStats(prev => ({
      correct: prev.correct + (wasCorrect ? 1 : 0),
      incorrect: prev.incorrect + (!wasCorrect ? 1 : 0),
      streak: wasCorrect ? prev.streak + 1 : 0,
      maxStreak: Math.max(prev.maxStreak, wasCorrect ? prev.streak + 1 : prev.streak),
      xpEarned: prev.xpEarned + xpGain
    }));

    setCompletedWords(prev => new Set([...prev, currentWord.id]));

    // Update word difficulty based on performance
    const newDifficulty = wasCorrect
      ? Math.min(currentWord.difficulty + 0.1, 5)
      : Math.max(currentWord.difficulty - 0.1, 1);

    // Here you would typically save this to backend
    console.log(`Word ${currentWord.english}: ${wasCorrect ? 'correct' : 'incorrect'}, new difficulty: ${newDifficulty}`);

    setShowResult(true);
    setTimeout(() => {
      if (currentIndex < words.length - 1) {
        setCurrentIndex(prev => prev + 1);
        setIsFlipped(false);
        setShowResult(false);
      } else {
        // Session complete
        onComplete && onComplete(sessionStats);
      }
    }, 1500);
  };

  const handleFlip = () => {
    setIsFlipped(!isFlipped);
  };

  const handleSkip = () => {
    setSessionStats(prev => ({
      ...prev,
      streak: 0
    }));

    if (currentIndex < words.length - 1) {
      setCurrentIndex(prev => prev + 1);
      setIsFlipped(false);
    } else {
      onComplete && onComplete(sessionStats);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-purple-50 to-pink-50 flex flex-col">
      {/* Header */}
      <div className="bg-white/90 backdrop-blur-sm border-b border-gray-200 p-4">
        <div className="max-w-2xl mx-auto">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-4">
              <Button variant="ghost" onClick={onClose}>
                ← Back
              </Button>
              <div>
                <h1 className="text-xl font-bold text-gray-900">Flashcard Mode</h1>
                <p className="text-sm text-gray-600">
                  Card {currentIndex + 1} of {words.length}
                </p>
              </div>
            </div>

            <div className="flex items-center space-x-3">
              {sessionStats.streak > 0 && (
                <StreakBadge days={sessionStats.streak} />
              )}
              <XPBadge xp={sessionStats.xpEarned} />
            </div>
          </div>

          <div className="mt-4">
            <Progress
              value={progress}
              variant="level"
              className="h-3"
            >
              {Math.round(progress)}%
            </Progress>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex items-center justify-center p-4">
        <div className="w-full max-w-md">
          <AnimatePresence mode="wait">
            {!showResult ? (
              <motion.div
                key={currentWord.id}
                initial={{ opacity: 0, rotateY: -90 }}
                animate={{ opacity: 1, rotateY: 0 }}
                exit={{ opacity: 0, rotateY: 90 }}
                transition={{ duration: 0.3 }}
              >
                {/* Flashcard */}
                <div
                  className="flashcard w-full h-80 cursor-pointer"
                  onClick={handleFlip}
                >
                  <div className={`flashcard-inner ${isFlipped ? 'flipped' : ''}`}>
                    {/* Front (English) */}
                    <Card className="flashcard-face bg-gradient-to-br from-blue-400 to-blue-600 text-white shadow-2xl">
                      <CardContent className="h-full flex flex-col justify-center items-center text-center p-8">
                        <div className="text-sm opacity-80 mb-4">English</div>
                        <div className="text-3xl font-bold mb-4">{currentWord.english}</div>
                        <div className="text-sm opacity-80">Tap to reveal translation</div>
                      </CardContent>
                    </Card>

                    {/* Back (Hebrew) */}
                    <Card className="flashcard-face flashcard-back bg-gradient-to-br from-green-400 to-green-600 text-white shadow-2xl">
                      <CardContent className="h-full flex flex-col justify-center items-center text-center p-8">
                        <div className="text-sm opacity-80 mb-4">Hebrew</div>
                        <div className="text-4xl font-bold mb-4" dir="rtl">
                          {currentWord.hebrew}
                        </div>
                        <div className="text-lg opacity-90">{currentWord.english}</div>
                      </CardContent>
                    </Card>
                  </div>
                </div>

                {/* Answer Buttons */}
                <AnimatePresence>
                  {isFlipped && (
                    <motion.div
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -20 }}
                      className="mt-6 space-y-3"
                    >
                      <div className="text-center text-gray-600 mb-4">
                        Did you know this word?
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <Button
                          onClick={() => handleAnswer(false)}
                          variant="error"
                          size="lg"
                          className="h-14"
                        >
                          ❌ No
                        </Button>
                        <Button
                          onClick={() => handleAnswer(true)}
                          variant="success"
                          size="lg"
                          className="h-14"
                        >
                          ✅ Yes
                        </Button>
                      </div>

                      <Button
                        onClick={handleSkip}
                        variant="outline"
                        className="w-full"
                      >
                        Skip
                      </Button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            ) : (
              <motion.div
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                className="text-center"
              >
                <div className="text-6xl mb-4">
                  {completedWords.has(currentWord.id) ? '🎉' : '📚'}
                </div>
                <div className="text-2xl font-bold text-gray-900 mb-2">
                  {completedWords.has(currentWord.id) ? 'Great job!' : 'Keep learning!'}
                </div>
                <XPBadge
                  xp={completedWords.has(currentWord.id) ? currentWord.difficulty * 10 : 5}
                  size="lg"
                  animated
                  unlocked
                />
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Session Stats */}
      <div className="bg-white/90 backdrop-blur-sm border-t border-gray-200 p-4">
        <div className="max-w-2xl mx-auto">
          <div className="grid grid-cols-4 gap-4 text-center text-sm">
            <div>
              <div className="font-semibold text-green-600">{sessionStats.correct}</div>
              <div className="text-gray-600">Correct</div>
            </div>
            <div>
              <div className="font-semibold text-red-600">{sessionStats.incorrect}</div>
              <div className="text-gray-600">Incorrect</div>
            </div>
            <div>
              <div className="font-semibold text-orange-600">{sessionStats.maxStreak}</div>
              <div className="text-gray-600">Best Streak</div>
            </div>
            <div>
              <div className="font-semibold text-purple-600">{sessionStats.xpEarned}</div>
              <div className="text-gray-600">XP Earned</div>
            </div>
          </div>
        </div>
      </div>

      {/* Instructions (first card only) */}
      {currentIndex === 0 && !isFlipped && (
        <motion.div
          initial={{ opacity: 0, y: 50 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.5 }}
          className="fixed bottom-20 left-1/2 transform -translate-x-1/2 bg-white/90 backdrop-blur-sm rounded-2xl p-4 shadow-lg max-w-sm text-center text-sm"
        >
          <div className="font-medium text-gray-900 mb-2">How to use:</div>
          <div className="text-gray-600 space-y-1">
            <div>• Tap the card to see the translation</div>
            <div>• Answer honestly to improve learning</div>
            <div>• Build streaks for bonus XP!</div>
          </div>
        </motion.div>
      )}
    </div>
  );
};

export default FlashcardMode;