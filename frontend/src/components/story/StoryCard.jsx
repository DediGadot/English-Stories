/**
 * StoryCard Component - Modern visual story cards with preview and metadata
 */

import React from 'react';
import { motion } from 'framer-motion';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/Card';
import { Button } from '../ui/Button';
import { Badge, XPBadge } from '../ui/Badge';
import { ReadingProgress } from '../ui/Progress';

const StoryCard = ({
  story = {
    id: 1,
    title: 'The Magic Adventure',
    topic: 'Magic and friendship',
    age: 8,
    preview: 'Once upon a time, in a magical forest filled with glowing trees and singing birds...',
    englishText: '',
    hebrewTranslation: '',
    wordCount: 150,
    estimatedReadTime: 2,
    difficulty: 'easy',
    xpReward: 25,
    isRead: false,
    readProgress: 0
  },
  onRead,
  onStartLearning,
  compact = false
}) => {
  const getDifficultyColor = (difficulty) => {
    switch (difficulty) {
      case 'easy': return 'text-green-600 bg-green-100';
      case 'medium': return 'text-yellow-600 bg-yellow-100';
      case 'hard': return 'text-red-600 bg-red-100';
      default: return 'text-gray-600 bg-gray-100';
    }
  };

  const cardVariants = {
    hidden: { opacity: 0, y: 20 },
    visible: { opacity: 1, y: 0 },
    hover: { scale: 1.02, y: -5 }
  };

  if (compact) {
    return (
      <motion.div
        variants={cardVariants}
        initial="hidden"
        animate="visible"
        whileHover="hover"
        className="bg-white rounded-2xl p-4 shadow-md border border-gray-100 cursor-pointer"
        onClick={() => onRead(story)}
      >
        <div className="flex items-start space-x-3">
          <div className="w-12 h-12 bg-gradient-to-br from-primary-400 to-primary-600 rounded-xl flex items-center justify-center text-white font-bold flex-shrink-0">
            {story.age}
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="font-semibold text-gray-900 truncate">{story.title}</h3>
            <p className="text-sm text-gray-600 line-clamp-2">{story.preview}</p>
            <div className="flex items-center space-x-2 mt-2">
              <Badge variant="outline" size="sm">{story.topic}</Badge>
              <XPBadge xp={story.xpReward} size="sm" />
            </div>
          </div>
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      variants={cardVariants}
      initial="hidden"
      animate="visible"
      whileHover="hover"
      transition={{ duration: 0.3 }}
    >
      <Card variant="story" className="h-full flex flex-col">
        <CardHeader className="pb-4">
          <div className="flex items-start justify-between">
            <div className="flex items-center space-x-3">
              <div className="w-16 h-16 bg-gradient-to-br from-primary-400 to-primary-600 rounded-2xl flex items-center justify-center text-white font-bold text-xl shadow-lg">
                {story.age}
              </div>
              <div>
                <CardTitle className="text-xl mb-1">{story.title}</CardTitle>
                <div className="flex items-center space-x-2">
                  <Badge variant="outline" size="sm">{story.topic}</Badge>
                  <Badge className={getDifficultyColor(story.difficulty)} size="sm">
                    {story.difficulty}
                  </Badge>
                </div>
              </div>
            </div>
            <XPBadge xp={story.xpReward} />
          </div>
        </CardHeader>

        <CardContent className="flex-1 flex flex-col">
          {/* Story Preview */}
          <div className="mb-4">
            <p className="text-gray-700 leading-relaxed line-clamp-3">
              {story.preview}
            </p>
          </div>

          {/* Story Metadata */}
          <div className="grid grid-cols-2 gap-4 mb-4 text-sm">
            <div className="flex items-center space-x-2 text-gray-600">
              <span>📖</span>
              <span>{story.wordCount} words</span>
            </div>
            <div className="flex items-center space-x-2 text-gray-600">
              <span>⏱️</span>
              <span>{story.estimatedReadTime} min read</span>
            </div>
          </div>

          {/* Reading Progress */}
          {story.isRead && story.readProgress > 0 && (
            <div className="mb-4">
              <ReadingProgress
                wordsRead={Math.floor(story.wordCount * story.readProgress)}
                totalWords={story.wordCount}
              />
            </div>
          )}

          {/* Action Buttons */}
          <div className="mt-auto space-y-2">
            <Button
              onClick={() => onRead(story)}
              className="w-full"
              variant={story.isRead ? "outline" : "primary"}
            >
              {story.isRead ? '📖 Read Again' : '🚀 Start Reading'}
            </Button>

            {story.isRead && (
              <Button
                onClick={() => onStartLearning(story)}
                variant="secondary"
                className="w-full"
                size="sm"
              >
                🎯 Practice Words
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    </motion.div>
  );
};

// Story Grid Component for displaying multiple stories
const StoryGrid = ({ stories = [], onRead, onStartLearning, loading = false }) => {
  if (loading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {[...Array(6)].map((_, index) => (
          <Card key={index} className="h-80 animate-pulse">
            <CardContent className="space-y-4">
              <div className="flex items-center space-x-3">
                <div className="w-16 h-16 bg-gray-200 rounded-2xl"></div>
                <div className="space-y-2">
                  <div className="h-6 bg-gray-200 rounded w-32"></div>
                  <div className="h-4 bg-gray-200 rounded w-24"></div>
                </div>
              </div>
              <div className="space-y-2">
                <div className="h-4 bg-gray-200 rounded"></div>
                <div className="h-4 bg-gray-200 rounded w-3/4"></div>
              </div>
              <div className="h-10 bg-gray-200 rounded"></div>
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  if (stories.length === 0) {
    return (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className="text-center py-12"
      >
        <div className="text-6xl mb-4">📚</div>
        <h3 className="text-xl font-semibold text-gray-900 mb-2">No stories yet!</h3>
        <p className="text-gray-600">Create your first story to get started on your reading adventure.</p>
      </motion.div>
    );
  }

  return (
    <motion.div
      className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
      initial="hidden"
      animate="visible"
      variants={{
        visible: {
          transition: {
            staggerChildren: 0.1
          }
        }
      }}
    >
      {stories.map((story) => (
        <StoryCard
          key={story.id}
          story={story}
          onRead={onRead}
          onStartLearning={onStartLearning}
        />
      ))}
    </motion.div>
  );
};

export { StoryCard, StoryGrid };
export default StoryCard;