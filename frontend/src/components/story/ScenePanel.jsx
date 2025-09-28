/**
 * ScenePanel Component - Individual scene display with illustration and interactive text
 * Reusable component for displaying story scenes with click-to-translate functionality
 */

import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Card, CardContent } from '../ui/Card';
import { Button } from '../ui/Button';

const ScenePanel = ({
  scene,
  sceneNumber,
  fontSize = 'lg',
  onWordClick,
  onSceneComplete,
  layout = 'side-by-side', // 'side-by-side', 'stacked', 'illustration-only', 'text-only'
  showVocabulary = true,
  autoPlay = false,
  className = ''
}) => {
  const [highlightedWord, setHighlightedWord] = useState(null);
  const [isReading, setIsReading] = useState(false);
  const [readingTime, setReadingTime] = useState(0);
  const [imageLoaded, setImageLoaded] = useState(false);
  const [imageError, setImageError] = useState(false);

  // Track reading time
  useEffect(() => {
    let timer;
    if (isReading) {
      timer = setInterval(() => {
        setReadingTime(prev => prev + 1);
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [isReading]);

  // Auto-complete scene after sufficient reading time
  useEffect(() => {
    if (readingTime >= 5 && onSceneComplete) { // 5 seconds minimum
      onSceneComplete(scene, sceneNumber, readingTime);
    }
  }, [readingTime, scene, sceneNumber, onSceneComplete]);

  const handleWordClick = (word, context = '') => {
    setHighlightedWord(word);

    // Call parent handler with enhanced context
    if (onWordClick) {
      onWordClick(word, context, {
        scene: sceneNumber,
        text: scene?.text,
        vocabulary: scene?.key_vocabulary
      });
    }

    // Clear highlight after animation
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
      const cleanWord = word.replace(/[.,!?;:"]/g, '').toLowerCase();
      const isVocabularyWord = vocabularyWords.includes(cleanWord);
      const isHighlighted = highlightedWord === cleanWord;

      return (
        <span
          key={index}
          className={`
            ${isVocabularyWord ?
              'cursor-pointer hover:bg-yellow-200 hover:rounded-lg px-1 py-0.5 transition-all duration-200 hover:scale-105 hover:shadow-sm' :
              ''
            }
            ${isHighlighted ? 'bg-yellow-300 rounded-lg px-1 py-0.5 font-semibold transform scale-105 shadow-sm' : ''}
            ${isVocabularyWord ? 'border-b-2 border-yellow-300 border-dashed' : ''}
          `}
          onClick={() => isVocabularyWord && handleWordClick(cleanWord, `Word from scene ${sceneNumber + 1}`)}
          onMouseEnter={() => isVocabularyWord && setIsReading(true)}
          title={isVocabularyWord ? `Click to translate "${cleanWord}" to Hebrew` : ''}
        >
          {word}{' '}
        </span>
      );
    });
  };

  const fontSizes = {
    sm: 'text-base leading-relaxed',
    md: 'text-lg leading-relaxed',
    lg: 'text-xl leading-relaxed',
    xl: 'text-2xl leading-relaxed'
  };

  // Illustration component
  const IllustrationPanel = ({ className: illustrationClassName = '' }) => (
    <Card className={`bg-gradient-to-br from-yellow-50 to-orange-50 shadow-lg rounded-2xl overflow-hidden ${illustrationClassName}`}>
      <CardContent className="p-0 h-full relative">
        <div className="h-full min-h-64 flex items-center justify-center bg-gradient-to-br from-yellow-100 to-orange-100 relative">
          {/* Actual illustration */}
          {scene?.illustration_url && !imageError && (
            <img
              src={scene.illustration_url}
              alt={`Scene ${sceneNumber + 1}: ${scene?.visual_description || 'Story illustration'}`}
              className={`w-full h-full object-cover transition-opacity duration-300 ${imageLoaded ? 'opacity-100' : 'opacity-0'}`}
              onLoad={() => setImageLoaded(true)}
              onError={() => setImageError(true)}
            />
          )}

          {/* Fallback illustration placeholder */}
          {(!scene?.illustration_url || imageError || !imageLoaded) && (
            <div className="flex flex-col items-center justify-center text-center p-6 absolute inset-0">
              <div className="text-4xl mb-3">🎨</div>
              <h3 className="text-md font-semibold text-gray-700 mb-2">
                Scene {sceneNumber + 1}
              </h3>
              {scene?.visual_description && (
                <p className="text-sm text-gray-600 italic max-w-xs">
                  {scene.visual_description}
                </p>
              )}
              {imageError && (
                <p className="text-xs text-gray-500 mt-2">
                  Illustration coming soon!
                </p>
              )}
            </div>
          )}

          {/* Scene number badge */}
          <div className="absolute top-3 left-3 bg-white/90 backdrop-blur-sm rounded-full w-8 h-8 flex items-center justify-center font-bold text-purple-600 shadow-md text-sm">
            {sceneNumber + 1}
          </div>

          {/* Reading indicator */}
          {isReading && (
            <motion.div
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              className="absolute top-3 right-3 bg-green-500 text-white rounded-full w-8 h-8 flex items-center justify-center shadow-md"
            >
              👁️
            </motion.div>
          )}
        </div>
      </CardContent>
    </Card>
  );

  // Text component
  const TextPanel = ({ className: textClassName = '' }) => (
    <Card className={`bg-white shadow-lg rounded-2xl overflow-hidden ${textClassName}`}>
      <CardContent className="p-6">
        <div
          className={`reading-text ${fontSizes[fontSize]} text-gray-800 select-text`}
          onMouseEnter={() => setIsReading(true)}
          onMouseLeave={() => setIsReading(false)}
          onTouchStart={() => setIsReading(true)}
        >
          {formatTextWithClickableWords(
            scene?.text || '',
            scene?.key_vocabulary || []
          )}
        </div>

        {/* Vocabulary highlights */}
        {showVocabulary && scene?.key_vocabulary?.length > 0 && (
          <div className="mt-6 pt-4 border-t border-gray-100">
            <h4 className="text-sm font-semibold text-gray-600 mb-3 flex items-center">
              <span className="mr-2">💡</span>
              Key Words (tap to translate):
            </h4>
            <div className="flex flex-wrap gap-2">
              {scene.key_vocabulary.map((word, index) => (
                <motion.button
                  key={index}
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  onClick={() => handleWordClick(word, `Vocabulary from scene ${sceneNumber + 1}`)}
                  className="px-3 py-1 bg-yellow-100 hover:bg-yellow-200 rounded-full text-sm font-medium text-gray-700 transition-colors touch-target shadow-sm"
                >
                  {word}
                </motion.button>
              ))}
            </div>
          </div>
        )}

        {/* Reading progress indicator */}
        {isReading && (
          <div className="mt-4 flex items-center text-xs text-gray-500">
            <div className="w-2 h-2 bg-green-400 rounded-full mr-2 animate-pulse"></div>
            Reading... {readingTime}s
          </div>
        )}
      </CardContent>
    </Card>
  );

  // Layout variants
  const renderLayout = () => {
    switch (layout) {
      case 'stacked':
        return (
          <div className="space-y-6">
            <IllustrationPanel className="h-64 md:h-80" />
            <TextPanel />
          </div>
        );

      case 'illustration-only':
        return <IllustrationPanel className="h-96" />;

      case 'text-only':
        return <TextPanel />;

      case 'side-by-side':
      default:
        return (
          <div className="grid lg:grid-cols-2 gap-6 items-start">
            <IllustrationPanel className="h-64 lg:h-80" />
            <TextPanel />
          </div>
        );
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -20 }}
      transition={{ duration: 0.3 }}
      className={`scene-panel ${className}`}
      role="article"
      aria-label={`Scene ${sceneNumber + 1} of the story`}
    >
      {renderLayout()}

      {/* Scene metadata (hidden but accessible to screen readers) */}
      <div className="sr-only">
        <h3>Scene {sceneNumber + 1}</h3>
        {scene?.visual_description && (
          <p>Visual description: {scene.visual_description}</p>
        )}
        {scene?.key_vocabulary?.length > 0 && (
          <div>
            <h4>Key vocabulary words:</h4>
            <ul>
              {scene.key_vocabulary.map((word, index) => (
                <li key={index}>{word}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </motion.div>
  );
};

export default ScenePanel;