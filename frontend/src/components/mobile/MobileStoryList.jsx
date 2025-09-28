/**
 * Mobile Story List - Optimized for one-thumb operation
 * Large touch targets, swipe navigation, content-first design
 */

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

const MobileStoryList = ({ stories = [], onRead, onStartLearning, loading = false }) => {
  const [selectedStory, setSelectedStory] = useState(null);

  const formatTime = (minutes) => {
    return minutes < 60 ? `${minutes}m` : `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
  };

  const getProgressColor = (progress) => {
    if (progress === 0) return 'bg-gray-200';
    if (progress < 0.5) return 'bg-orange-400';
    if (progress < 1) return 'bg-blue-400';
    return 'bg-green-400';
  };

  const getDifficultyEmoji = (age) => {
    if (age <= 6) return '🌱';
    if (age <= 10) return '🌳';
    return '🏔️';
  };

  if (loading) {
    return (
      <div className="space-y-4 p-4">
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-32 bg-gray-100 rounded-3xl animate-pulse" />
        ))}
      </div>
    );
  }

  if (stories.length === 0) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex flex-col items-center justify-center py-16 text-center"
      >
        <div className="text-6xl mb-4">📚</div>
        <h3 className="text-xl font-semibold text-gray-900 mb-2">
          No stories yet!
        </h3>
        <p className="text-gray-600 mb-8">
          Create your first story to start reading
        </p>
      </motion.div>
    );
  }

  return (
    <div className="space-y-4 p-4 pb-24">
      {stories.map((story, index) => (
        <motion.div
          key={story.id}
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: index * 0.1 }}
          className="relative"
        >
          {/* Main Story Card */}
          <motion.div
            onClick={() => onRead(story)}
            className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden"
            whileTap={{ scale: 0.98 }}
          >
            {/* Story Header */}
            <div className="p-6 pb-4">
              <div className="flex items-start justify-between mb-3">
                <div className="flex-1 mr-4">
                  <h3 className="text-xl font-bold text-gray-900 leading-tight mb-2">
                    {story.title}
                  </h3>
                  <p className="text-gray-600 text-sm leading-relaxed line-clamp-2">
                    {story.preview || story.topic}
                  </p>
                </div>

                {/* Age Badge */}
                <div className="flex-shrink-0 w-12 h-12 bg-primary-500 rounded-2xl flex items-center justify-center">
                  <span className="text-white font-bold text-sm">{story.age}</span>
                </div>
              </div>

              {/* Story Metadata */}
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-4 text-sm text-gray-500">
                  <span className="flex items-center">
                    {getDifficultyEmoji(story.age)}
                    <span className="ml-1">{story.difficulty || 'Easy'}</span>
                  </span>
                  <span className="flex items-center">
                    📖 {story.wordCount || 0} words
                  </span>
                  <span className="flex items-center">
                    ⏱️ {formatTime(story.estimatedReadTime || 1)}
                  </span>
                </div>

                {/* XP Badge */}
                <div className="flex items-center bg-purple-50 px-3 py-1 rounded-full">
                  <span className="text-purple-600 text-sm font-medium">
                    +{story.xpReward || 25} XP
                  </span>
                </div>
              </div>
            </div>

            {/* Progress Bar */}
            {story.readProgress > 0 && (
              <div className="px-6 pb-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs text-gray-500">
                    {Math.round(story.readProgress * 100)}% complete
                  </span>
                  {story.isRead && (
                    <span className="text-xs text-green-600 font-medium">
                      ✅ Finished
                    </span>
                  )}
                </div>
                <div className="w-full bg-gray-200 rounded-full h-2">
                  <motion.div
                    className={`h-2 rounded-full ${getProgressColor(story.readProgress)}`}
                    initial={{ width: 0 }}
                    animate={{ width: `${story.readProgress * 100}%` }}
                    transition={{ duration: 0.8, ease: "easeOut" }}
                  />
                </div>
              </div>
            )}

            {/* Action Area */}
            <div className="px-6 pb-6">
              <div className="flex space-x-3">
                {/* Primary Action */}
                <motion.button
                  onClick={(e) => {
                    e.stopPropagation();
                    onRead(story);
                  }}
                  className={`
                    flex-1 py-4 px-6 rounded-2xl font-medium text-center
                    ${story.isRead
                      ? 'bg-gray-100 text-gray-700'
                      : 'bg-primary-500 text-white'
                    }
                  `}
                  whileTap={{ scale: 0.98 }}
                >
                  {story.isRead ? '📖 Read Again' : '🚀 Start Reading'}
                </motion.button>

                {/* Secondary Action */}
                {story.isRead && (
                  <motion.button
                    onClick={(e) => {
                      e.stopPropagation();
                      onStartLearning(story);
                    }}
                    className="py-4 px-6 bg-amber-500 text-white rounded-2xl font-medium"
                    whileTap={{ scale: 0.98 }}
                  >
                    🎯
                  </motion.button>
                )}

                {/* Options Button */}
                <motion.button
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedStory(selectedStory === story.id ? null : story.id);
                  }}
                  className="py-4 px-6 bg-gray-100 text-gray-600 rounded-2xl"
                  whileTap={{ scale: 0.98 }}
                >
                  ⋯
                </motion.button>
              </div>
            </div>

            {/* Expandable Options */}
            <AnimatePresence>
              {selectedStory === story.id && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.2 }}
                  className="border-t border-gray-100 bg-gray-50 overflow-hidden"
                >
                  <div className="p-6 space-y-3">
                    <button className="w-full py-3 px-4 bg-white text-gray-700 rounded-xl text-left hover:bg-gray-50">
                      📤 Share Story
                    </button>
                    <button className="w-full py-3 px-4 bg-white text-gray-700 rounded-xl text-left hover:bg-gray-50">
                      💾 Save for Later
                    </button>
                    <button className="w-full py-3 px-4 bg-white text-red-600 rounded-xl text-left hover:bg-red-50">
                      🗑️ Delete Story
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        </motion.div>
      ))}

      {/* Create Story Prompt */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: stories.length * 0.1 + 0.2 }}
        className="bg-gradient-to-r from-primary-50 to-secondary-50 rounded-3xl p-6 text-center border-2 border-dashed border-primary-200"
      >
        <div className="text-4xl mb-3">✨</div>
        <h3 className="text-lg font-semibold text-gray-900 mb-2">
          Create another story?
        </h3>
        <p className="text-gray-600 text-sm mb-4">
          Tap the Create tab to make a new adventure
        </p>
      </motion.div>
    </div>
  );
};

export default MobileStoryList;