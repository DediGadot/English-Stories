/**
 * PlayerProfile Component - Gamified user profile with XP, level, and achievements
 */

import React from 'react';
import { motion } from 'framer-motion';
import { XPBar, StreakProgress } from '../ui/Progress';
import { LevelBadge, StreakBadge, AchievementBadge } from '../ui/Badge';
import { Card, CardContent } from '../ui/Card';

const PlayerProfile = ({
  player = {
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
  },
  compact = false
}) => {
  const xpPercentage = (player.currentXP / player.xpToNext) * 100;

  if (compact) {
    return (
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex items-center space-x-4 bg-white/80 backdrop-blur-sm rounded-2xl p-4 shadow-lg"
      >
        <div className="w-12 h-12 bg-gradient-to-br from-primary-400 to-primary-600 rounded-full flex items-center justify-center text-white font-bold text-lg">
          {player.name.charAt(0)}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center space-x-2">
            <h3 className="font-semibold text-gray-900 truncate">{player.name}</h3>
            <LevelBadge level={player.level} size="sm" />
          </div>
          <div className="w-24">
            <XPBar
              current={player.currentXP}
              total={player.xpToNext}
              level={player.level}
              size="sm"
            />
          </div>
        </div>
        {player.streak > 0 && (
          <StreakBadge days={player.streak} size="sm" />
        )}
      </motion.div>
    );
  }

  return (
    <Card variant="interactive" className="bg-gradient-to-br from-white to-blue-50">
      <CardContent className="space-y-6">
        {/* Profile Header */}
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          className="text-center"
        >
          <div className="w-20 h-20 bg-gradient-to-br from-primary-400 to-primary-600 rounded-full flex items-center justify-center text-white font-bold text-2xl mx-auto mb-4 shadow-lg">
            {player.name.charAt(0)}
          </div>
          <h2 className="text-2xl font-bold text-gray-900 mb-2">{player.name}</h2>
          <div className="flex items-center justify-center space-x-2">
            <LevelBadge level={player.level} />
            {player.streak > 0 && <StreakBadge days={player.streak} />}
          </div>
        </motion.div>

        {/* XP Progress */}
        <motion.div
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: 0.1 }}
        >
          <XPBar
            current={player.currentXP}
            total={player.xpToNext}
            level={player.level}
          />
        </motion.div>

        {/* Stats Grid */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="grid grid-cols-3 gap-4"
        >
          <div className="text-center p-3 bg-white rounded-xl shadow-sm">
            <div className="text-2xl font-bold text-primary-600">{player.totalXP}</div>
            <div className="text-sm text-gray-600">Total XP</div>
          </div>
          <div className="text-center p-3 bg-white rounded-xl shadow-sm">
            <div className="text-2xl font-bold text-green-600">{player.storiesRead}</div>
            <div className="text-sm text-gray-600">Stories</div>
          </div>
          <div className="text-center p-3 bg-white rounded-xl shadow-sm">
            <div className="text-2xl font-bold text-purple-600">{player.wordsLearned}</div>
            <div className="text-sm text-gray-600">Words</div>
          </div>
        </motion.div>

        {/* Achievements */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="space-y-3"
        >
          <h3 className="font-semibold text-gray-900">Achievements</h3>
          <div className="flex flex-wrap gap-2">
            {player.achievements.map((achievement, index) => (
              <motion.div
                key={achievement.id}
                initial={{ opacity: 0, scale: 0 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.4 + index * 0.1 }}
              >
                <AchievementBadge
                  title={achievement.title}
                  unlocked={achievement.unlocked}
                  className={achievement.unlocked ? '' : 'opacity-50'}
                />
              </motion.div>
            ))}
          </div>
        </motion.div>

        {/* Next Level Preview */}
        {player.currentXP / player.xpToNext > 0.8 && (
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.5 }}
            className="bg-gradient-to-r from-yellow-100 to-yellow-200 rounded-xl p-4 border border-yellow-300"
          >
            <div className="flex items-center space-x-2">
              <span className="text-2xl">🎉</span>
              <div>
                <div className="font-semibold text-yellow-800">Almost Level {player.level + 1}!</div>
                <div className="text-sm text-yellow-700">
                  Only {player.xpToNext - player.currentXP} XP to go
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </CardContent>
    </Card>
  );
};

export default PlayerProfile;