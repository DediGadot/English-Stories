/**
 * Mobile Story Creator - Progressive disclosure following Wroblewski principles
 * One question per screen, voice-first, minimal cognitive load
 */

import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Button } from '../ui/Button';

const MobileStoryCreator = ({ onStoryGenerated, onError, onClose }) => {
  const [step, setStep] = useState(1);
  const [topic, setTopic] = useState('');
  const [age, setAge] = useState(8);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const inputRef = useRef(null);

  // Voice recognition setup
  const [voiceSupported] = useState(
    typeof window !== 'undefined' &&
    ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window)
  );

  const suggestions = [
    '🐉 Dragons',
    '🚀 Space Adventure',
    '🌟 Magic Forest',
    '🐱 Friendly Animals',
    '🏰 Fairy Tale',
    '🌊 Ocean Adventure'
  ];

  useEffect(() => {
    if (step === 1 && inputRef.current) {
      inputRef.current.focus();
    }
  }, [step]);

  const handleVoiceInput = () => {
    if (!voiceSupported) return;

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    const recognition = new SpeechRecognition();

    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.lang = 'en-US';

    setIsListening(true);

    recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript;
      setTopic(transcript);
      setIsListening(false);
      setTimeout(() => setStep(2), 500);
    };

    recognition.onerror = () => {
      setIsListening(false);
      onError?.('Voice input failed. Please try typing instead.');
    };

    recognition.onend = () => {
      setIsListening(false);
    };

    recognition.start();
  };

  const handleTopicSubmit = () => {
    if (topic.trim()) {
      setStep(2);
    }
  };

  const handleAgeSelect = (selectedAge) => {
    setAge(selectedAge);
    setStep(3);
  };

  const handleCreateStory = async () => {
    setIsGenerating(true);
    try {
      // Simulate API call - replace with actual API
      await new Promise(resolve => setTimeout(resolve, 2000));

      const story = {
        topic: topic.trim(),
        age,
        title: `${topic.charAt(0).toUpperCase() + topic.slice(1)} Adventure`,
        content: `This is a generated story about ${topic} for a ${age}-year-old.`,
        wordCount: 150
      };

      onStoryGenerated?.(story);
    } catch (error) {
      onError?.('Failed to create story. Please try again.');
    } finally {
      setIsGenerating(false);
    }
  };

  const ageOptions = [
    { value: 5, emoji: '👶', label: '3-5 years' },
    { value: 8, emoji: '👦', label: '6-8 years' },
    { value: 11, emoji: '👧', label: '9-11 years' },
    { value: 14, emoji: '🧒', label: '12+ years' }
  ];

  const slideVariants = {
    enter: (direction) => ({
      x: direction > 0 ? 300 : -300,
      opacity: 0
    }),
    center: {
      zIndex: 1,
      x: 0,
      opacity: 1
    },
    exit: (direction) => ({
      zIndex: 0,
      x: direction < 0 ? 300 : -300,
      opacity: 0
    })
  };

  return (
    <div className="fixed inset-0 z-50 bg-white">
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b border-gray-100">
        <button
          onClick={onClose}
          className="p-2 text-gray-500 hover:text-gray-700 rounded-full"
        >
          ← Back
        </button>
        <div className="flex space-x-2">
          {[1, 2, 3].map((s) => (
            <div
              key={s}
              className={`w-2 h-2 rounded-full ${
                s <= step ? 'bg-primary-500' : 'bg-gray-200'
              }`}
            />
          ))}
        </div>
        <div className="w-8" />
      </div>

      {/* Content */}
      <div className="flex-1 overflow-hidden">
        <AnimatePresence mode="wait" custom={step}>
          {step === 1 && (
            <motion.div
              key="step1"
              custom={step}
              variants={slideVariants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{
                x: { type: "spring", stiffness: 300, damping: 30 },
                opacity: { duration: 0.2 }
              }}
              className="flex flex-col h-full p-6"
            >
              <div className="flex-1 flex flex-col justify-center">
                <h1 className="text-3xl font-bold text-gray-900 text-center mb-2">
                  What story would you like?
                </h1>
                <p className="text-gray-600 text-center mb-12">
                  Tell me what your story should be about
                </p>

                {/* Voice Input Button */}
                {voiceSupported && (
                  <motion.button
                    onClick={handleVoiceInput}
                    disabled={isListening}
                    className={`
                      w-24 h-24 mx-auto mb-8 rounded-full
                      flex items-center justify-center text-3xl
                      ${isListening
                        ? 'bg-red-500 text-white animate-pulse'
                        : 'bg-primary-500 text-white shadow-lg'
                      }
                    `}
                    whileTap={{ scale: 0.95 }}
                  >
                    {isListening ? '🎤' : '🎤'}
                  </motion.button>
                )}

                {/* Text Input */}
                <div className="mb-8">
                  <input
                    ref={inputRef}
                    type="text"
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    onKeyPress={(e) => e.key === 'Enter' && handleTopicSubmit()}
                    placeholder="Type your idea here..."
                    className="w-full px-6 py-4 text-lg border-2 border-gray-200 rounded-2xl focus:border-primary-500 focus:outline-none"
                  />
                </div>

                {/* Suggestions */}
                <div className="mb-8">
                  <p className="text-sm text-gray-500 mb-4">Or try one of these:</p>
                  <div className="grid grid-cols-2 gap-3">
                    {suggestions.map((suggestion) => (
                      <button
                        key={suggestion}
                        onClick={() => {
                          setTopic(suggestion.split(' ').slice(1).join(' '));
                          setTimeout(handleTopicSubmit, 100);
                        }}
                        className="p-4 bg-gray-50 rounded-2xl text-left hover:bg-gray-100 transition-colors"
                      >
                        <span className="text-lg">{suggestion}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Continue Button */}
              <Button
                onClick={handleTopicSubmit}
                disabled={!topic.trim()}
                size="xl"
                className="w-full mb-4"
              >
                Continue →
              </Button>
            </motion.div>
          )}

          {step === 2 && (
            <motion.div
              key="step2"
              custom={step}
              variants={slideVariants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{
                x: { type: "spring", stiffness: 300, damping: 30 },
                opacity: { duration: 0.2 }
              }}
              className="flex flex-col h-full p-6"
            >
              <div className="flex-1 flex flex-col justify-center">
                <h1 className="text-3xl font-bold text-gray-900 text-center mb-2">
                  Who's reading this story?
                </h1>
                <p className="text-gray-600 text-center mb-12">
                  Choose the age group for better storytelling
                </p>

                <div className="grid grid-cols-2 gap-4 mb-8">
                  {ageOptions.map((option) => (
                    <motion.button
                      key={option.value}
                      onClick={() => handleAgeSelect(option.value)}
                      className={`
                        p-6 rounded-2xl border-2 text-center
                        ${age === option.value
                          ? 'border-primary-500 bg-primary-50'
                          : 'border-gray-200 bg-white'
                        }
                      `}
                      whileTap={{ scale: 0.95 }}
                    >
                      <div className="text-4xl mb-2">{option.emoji}</div>
                      <div className="font-medium text-gray-900">{option.label}</div>
                    </motion.button>
                  ))}
                </div>
              </div>

              <Button
                onClick={() => setStep(1)}
                variant="outline"
                size="xl"
                className="w-full"
              >
                ← Back
              </Button>
            </motion.div>
          )}

          {step === 3 && (
            <motion.div
              key="step3"
              custom={step}
              variants={slideVariants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{
                x: { type: "spring", stiffness: 300, damping: 30 },
                opacity: { duration: 0.2 }
              }}
              className="flex flex-col h-full p-6"
            >
              <div className="flex-1 flex flex-col justify-center">
                <div className="text-center mb-12">
                  <div className="text-6xl mb-4">✨</div>
                  <h1 className="text-3xl font-bold text-gray-900 mb-4">
                    Ready to create!
                  </h1>
                  <div className="bg-gray-50 rounded-2xl p-6 text-left">
                    <div className="text-sm text-gray-500 mb-2">Your story:</div>
                    <div className="font-medium text-gray-900 mb-4">"{topic}"</div>
                    <div className="text-sm text-gray-500">
                      For {ageOptions.find(opt => opt.value === age)?.label}
                    </div>
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <Button
                  onClick={handleCreateStory}
                  disabled={isGenerating}
                  loading={isGenerating}
                  size="xl"
                  className="w-full"
                >
                  {isGenerating ? 'Creating Magic...' : 'Create Story ✨'}
                </Button>

                <Button
                  onClick={() => setStep(2)}
                  variant="outline"
                  size="xl"
                  className="w-full"
                >
                  ← Change Age
                </Button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};

export default MobileStoryCreator;