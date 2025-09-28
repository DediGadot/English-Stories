/**
 * Mobile Story Reader - Distraction-free reading optimized for mobile
 * Minimal chrome, thumb-zone controls, optimal typography
 */

import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

const MobileStoryReader = ({ story, onComplete, onClose }) => {
  const [fontSize, setFontSize] = useState('md');
  const [showControls, setShowControls] = useState(false);
  const [readingProgress, setReadingProgress] = useState(0);
  const [wordsRead, setWordsRead] = useState(0);
  const [selectedWord, setSelectedWord] = useState(null);
  const [showTranslation, setShowTranslation] = useState(false);
  const scrollRef = useRef(null);
  const lastTapRef = useRef(0);

  const fontSizes = {
    sm: { size: 'text-lg', lineHeight: 'leading-relaxed' },
    md: { size: 'text-xl', lineHeight: 'leading-relaxed' },
    lg: { size: 'text-2xl', lineHeight: 'leading-relaxed' },
    xl: { size: 'text-3xl', lineHeight: 'leading-loose' }
  };

  useEffect(() => {
    const handleScroll = () => {
      if (!scrollRef.current) return;

      const { scrollTop, scrollHeight, clientHeight } = scrollRef.current;
      const progress = Math.min(scrollTop / (scrollHeight - clientHeight), 1);

      setReadingProgress(progress);
      setWordsRead(Math.floor((story?.wordCount || 0) * progress));

      // Auto-hide controls when scrolling
      if (showControls) {
        setShowControls(false);
      }
    };

    const scrollElement = scrollRef.current;
    if (scrollElement) {
      scrollElement.addEventListener('scroll', handleScroll);
      return () => scrollElement.removeEventListener('scroll', handleScroll);
    }
  }, [showControls, story?.wordCount]);

  // Complete story when reaching 90%
  useEffect(() => {
    if (readingProgress >= 0.9 && !story?.isRead) {
      setTimeout(() => {
        onComplete?.(story, {
          xp: story?.xpReward || 25,
          wordsRead: wordsRead
        });
      }, 1000);
    }
  }, [readingProgress, story, wordsRead, onComplete]);

  const handleWordClick = (word, event) => {
    const cleanWord = word.replace(/[.,!?;:]/g, '').toLowerCase();

    // Check if word has translation
    const translation = story?.wordTranslations?.[cleanWord];
    if (translation) {
      setSelectedWord({ word: cleanWord, translation, rect: event.target.getBoundingClientRect() });
      setShowTranslation(true);
    }
  };

  const handleTextTap = () => {
    const now = Date.now();
    const timeSinceLastTap = now - lastTapRef.current;
    lastTapRef.current = now;

    // Double tap to show controls
    if (timeSinceLastTap < 300) {
      setShowControls(!showControls);
    }
  };

  const formatTextWithClickableWords = (text) => {
    if (!text) return null;

    return text.split(' ').map((word, index) => {
      const cleanWord = word.replace(/[.,!?;:]/g, '').toLowerCase();
      const hasTranslation = story?.wordTranslations?.[cleanWord];

      return (
        <span
          key={index}
          className={`
            ${hasTranslation ? 'cursor-pointer hover:bg-yellow-100 active:bg-yellow-200 px-1 py-0.5 rounded' : ''}
            transition-colors duration-150
          `}
          onClick={(e) => hasTranslation && handleWordClick(cleanWord, e)}
        >
          {word}{' '}
        </span>
      );
    });
  };

  return (
    <div className="fixed inset-0 bg-white z-50 flex flex-col">
      {/* Progress Bar */}
      <div className="fixed top-0 left-0 right-0 z-10">
        <div className="h-1 bg-gray-100">
          <motion.div
            className="h-full bg-primary-500"
            initial={{ width: 0 }}
            animate={{ width: `${readingProgress * 100}%` }}
            transition={{ type: "spring", stiffness: 100 }}
          />
        </div>
      </div>

      {/* Header (Collapsible) */}
      <AnimatePresence>
        {showControls && (
          <motion.div
            initial={{ y: -60, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -60, opacity: 0 }}
            className="bg-white/95 backdrop-blur-sm border-b border-gray-100 p-4 mt-1"
          >
            <div className="flex items-center justify-between">
              <button
                onClick={onClose}
                className="p-2 text-gray-600 hover:text-gray-900 rounded-full"
              >
                ← Back
              </button>

              <div className="text-center">
                <h1 className="font-semibold text-gray-900 text-sm">
                  {story?.title || 'Story'}
                </h1>
                <p className="text-xs text-gray-500">
                  {Math.round(readingProgress * 100)}% • {wordsRead} words
                </p>
              </div>

              <button
                onClick={() => setShowControls(false)}
                className="p-2 text-gray-600 hover:text-gray-900 rounded-full"
              >
                ✕
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Story Content */}
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto px-6 py-8"
        onClick={handleTextTap}
        style={{
          paddingBottom: '120px', // Extra space for comfortable reading
          scrollBehavior: 'smooth'
        }}
      >
        <div className={`
          ${fontSizes[fontSize].size}
          ${fontSizes[fontSize].lineHeight}
          text-gray-900 max-w-none
        `}>
          {/* Story Title */}
          <h1 className="text-2xl font-bold text-gray-900 mb-8 text-center">
            {story?.title}
          </h1>

          {/* Story Text */}
          <div className="prose prose-lg max-w-none">
            {formatTextWithClickableWords(story?.englishText || story?.content)}
          </div>

          {/* Hebrew Translation (if available) */}
          {story?.hebrewTranslation && (
            <div className="mt-12 p-6 bg-yellow-50 rounded-2xl">
              <h3 className="text-lg font-semibold text-gray-900 mb-4 text-center">
                🇮🇱 Hebrew Translation
              </h3>
              <div className="text-right text-lg leading-relaxed" dir="rtl">
                {story.hebrewTranslation}
              </div>
            </div>
          )}

          {/* Completion Message */}
          {readingProgress >= 0.9 && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="mt-12 p-6 bg-green-50 rounded-2xl text-center"
            >
              <div className="text-4xl mb-4">🎉</div>
              <h3 className="text-lg font-semibold text-green-900 mb-2">
                Story Complete!
              </h3>
              <p className="text-green-700">
                Great job reading "{story?.title}"!
              </p>
            </motion.div>
          )}
        </div>
      </div>

      {/* Bottom Controls (Floating) */}
      <AnimatePresence>
        {showControls && (
          <motion.div
            initial={{ y: 100, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 100, opacity: 0 }}
            className="absolute bottom-6 left-6 right-6"
          >
            <div className="bg-white/95 backdrop-blur-sm rounded-2xl border border-gray-200 shadow-lg p-4">
              <div className="flex items-center justify-between">
                {/* Font Size Controls */}
                <div className="flex items-center space-x-2">
                  <span className="text-sm text-gray-500">Size:</span>
                  {['sm', 'md', 'lg', 'xl'].map((size) => (
                    <button
                      key={size}
                      onClick={() => setFontSize(size)}
                      className={`
                        w-8 h-8 rounded-full text-xs font-medium
                        ${fontSize === size
                          ? 'bg-primary-500 text-white'
                          : 'bg-gray-100 text-gray-600'
                        }
                      `}
                    >
                      A
                    </button>
                  ))}
                </div>

                {/* Reading Stats */}
                <div className="text-center">
                  <div className="text-sm font-medium text-gray-900">
                    {Math.round(readingProgress * 100)}%
                  </div>
                  <div className="text-xs text-gray-500">
                    {wordsRead} / {story?.wordCount || 0}
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Word Translation Popup */}
      <AnimatePresence>
        {showTranslation && selectedWord && (
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9 }}
            className="absolute inset-0 bg-black/50 flex items-center justify-center p-6 z-20"
            onClick={() => setShowTranslation(false)}
          >
            <motion.div
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-2xl p-6 max-w-sm w-full"
            >
              <div className="text-center">
                <div className="text-2xl font-bold text-gray-900 mb-2">
                  {selectedWord.word}
                </div>
                <div className="text-lg text-gray-600 mb-4">
                  {selectedWord.translation}
                </div>
                <button
                  onClick={() => setShowTranslation(false)}
                  className="px-6 py-2 bg-primary-500 text-white rounded-xl font-medium"
                >
                  Got it!
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Tap hint overlay */}
      {!showControls && readingProgress < 0.1 && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ delay: 2 }}
          className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 pointer-events-none"
        >
          <div className="bg-black/75 text-white px-4 py-2 rounded-xl text-sm">
            Double-tap for controls
          </div>
        </motion.div>
      )}
    </div>
  );
};

export default MobileStoryReader;