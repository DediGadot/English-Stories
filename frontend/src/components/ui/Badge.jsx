/**
 * Badge Component - Gamification badges with unlock animations
 */

import React from 'react';
import { motion } from 'framer-motion';
import { cva } from 'class-variance-authority';

const badgeVariants = cva(
  'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2',
  {
    variants: {
      variant: {
        default: 'border-transparent bg-primary-500 text-white hover:bg-primary-600',
        secondary: 'border-transparent bg-secondary-500 text-white hover:bg-secondary-600',
        destructive: 'border-transparent bg-red-500 text-white hover:bg-red-600',
        success: 'border-transparent bg-green-500 text-white hover:bg-green-600',
        warning: 'border-transparent bg-yellow-500 text-white hover:bg-yellow-600',
        outline: 'text-gray-700 border-gray-300 hover:bg-gray-50',
        xp: 'border-transparent bg-gradient-to-r from-purple-500 to-purple-600 text-white',
        streak: 'border-transparent bg-gradient-to-r from-orange-500 to-red-500 text-white',
        level: 'border-transparent bg-gradient-to-r from-blue-500 to-indigo-600 text-white',
        achievement: 'border-transparent bg-gradient-to-r from-yellow-400 to-yellow-600 text-white shadow-lg',
      },
      size: {
        sm: 'px-2 py-1 text-xs',
        md: 'px-3 py-1 text-sm',
        lg: 'px-4 py-2 text-base',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'md',
    },
  }
);

const Badge = React.forwardRef(({
  className,
  variant,
  size,
  children,
  animated = false,
  unlocked = false,
  icon,
  ...props
}, ref) => {
  const BadgeComponent = animated ? motion.div : 'div';

  const animationProps = animated ? {
    initial: unlocked ? { scale: 0, rotate: -180 } : { scale: 1 },
    animate: unlocked ? { scale: 1, rotate: 0 } : { scale: 1 },
    transition: { type: "spring", stiffness: 400, damping: 17 }
  } : {};

  const unlockClass = unlocked ? 'badge-unlock' : '';

  return (
    <BadgeComponent
      className={`${badgeVariants({ variant, size })} ${unlockClass} ${className || ''}`}
      ref={ref}
      {...animationProps}
      {...props}
    >
      {icon && <span className="mr-1">{icon}</span>}
      {children}
    </BadgeComponent>
  );
});

// Specific badge types for gamification
const XPBadge = ({ xp, ...props }) => (
  <Badge variant="xp" icon="✨" {...props}>
    +{xp} XP
  </Badge>
);

const StreakBadge = ({ days, ...props }) => (
  <Badge variant="streak" icon="🔥" {...props}>
    {days} day streak
  </Badge>
);

const LevelBadge = ({ level, ...props }) => (
  <Badge variant="level" icon="⭐" {...props}>
    Level {level}
  </Badge>
);

const AchievementBadge = ({ title, unlocked = false, ...props }) => (
  <Badge
    variant="achievement"
    icon="🏆"
    animated={true}
    unlocked={unlocked}
    {...props}
  >
    {title}
  </Badge>
);

Badge.displayName = 'Badge';

export {
  Badge,
  XPBadge,
  StreakBadge,
  LevelBadge,
  AchievementBadge,
  badgeVariants
};