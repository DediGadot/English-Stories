/**
 * Progress Component - XP bars and progress indicators with animations
 */

import React from 'react';
import { motion } from 'framer-motion';
import { cva } from 'class-variance-authority';

const progressVariants = cva(
  'relative overflow-hidden rounded-full',
  {
    variants: {
      variant: {
        default: 'bg-gray-200',
        xp: 'bg-gray-200 xp-bar',
        level: 'bg-blue-100',
        story: 'bg-green-100',
        streak: 'bg-orange-100',
      },
      size: {
        sm: 'h-2',
        md: 'h-4',
        lg: 'h-6',
        xl: 'h-8',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'md',
    },
  }
);

const Progress = React.forwardRef(({
  className,
  variant,
  size,
  value = 0,
  max = 100,
  animated = true,
  showSparkle = false,
  color,
  children,
  ...props
}, ref) => {
  const percentage = Math.min(Math.max((value / max) * 100, 0), 100);

  const getProgressColor = () => {
    if (color) return color;

    switch (variant) {
      case 'xp':
        return 'from-purple-500 to-purple-600';
      case 'level':
        return 'from-blue-500 to-blue-600';
      case 'story':
        return 'from-green-500 to-green-600';
      case 'streak':
        return 'from-orange-500 to-red-500';
      default:
        return 'from-primary-500 to-primary-600';
    }
  };

  const ProgressBar = animated ? motion.div : 'div';

  const animationProps = animated ? {
    initial: { width: 0 },
    animate: { width: `${percentage}%` },
    transition: { duration: 1, ease: "easeOut" }
  } : { style: { width: `${percentage}%` } };

  return (
    <div
      className={progressVariants({ variant, size, className })}
      ref={ref}
      {...props}
    >
      <ProgressBar
        className={`h-full bg-gradient-to-r ${getProgressColor()} rounded-full relative overflow-hidden`}
        {...animationProps}
      >
        {showSparkle && percentage > 0 && (
          <div className="xp-sparkle" />
        )}
      </ProgressBar>
      {children && (
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="text-xs font-medium text-gray-700">
            {children}
          </span>
        </div>
      )}
    </div>
  );
});

// Specialized progress components for gamification
const XPBar = ({ current, total, level, ...props }) => {
  const percentage = (current / total) * 100;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-sm">
        <span className="font-medium text-purple-700">Level {level}</span>
        <span className="text-gray-600">{current}/{total} XP</span>
      </div>
      <Progress
        variant="xp"
        value={current}
        max={total}
        showSparkle={true}
        animated={true}
        size="lg"
        {...props}
      >
        {Math.round(percentage)}%
      </Progress>
    </div>
  );
};

const StoryProgress = ({ completed, total, ...props }) => {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-sm">
        <span className="font-medium text-green-700">Stories Read</span>
        <span className="text-gray-600">{completed}/{total}</span>
      </div>
      <Progress
        variant="story"
        value={completed}
        max={total}
        animated={true}
        {...props}
      />
    </div>
  );
};

const StreakProgress = ({ current, target, ...props }) => {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-sm">
        <span className="font-medium text-orange-700">Daily Streak</span>
        <span className="text-gray-600">{current}/{target} days</span>
      </div>
      <Progress
        variant="streak"
        value={current}
        max={target}
        animated={true}
        {...props}
      />
    </div>
  );
};

const ReadingProgress = ({ wordsRead, totalWords, ...props }) => {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-sm">
        <span className="font-medium text-blue-700">Reading Progress</span>
        <span className="text-gray-600">{wordsRead}/{totalWords} words</span>
      </div>
      <Progress
        variant="level"
        value={wordsRead}
        max={totalWords}
        animated={true}
        size="sm"
        {...props}
      />
    </div>
  );
};

Progress.displayName = 'Progress';

export {
  Progress,
  XPBar,
  StoryProgress,
  StreakProgress,
  ReadingProgress,
  progressVariants
};