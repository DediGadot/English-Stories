/**
 * Bottom Navigation Component - Mobile-first, thumb-zone optimized
 * Following Luke Wroblewski's mobile UX principles
 */

import React from 'react';
import { motion } from 'framer-motion';

const BottomNavigation = ({ currentView, onViewChange }) => {
  const navItems = [
    {
      id: 'home',
      label: 'Read',
      icon: '📚',
      activeIcon: '📖'
    },
    {
      id: 'create',
      label: 'Create',
      icon: '✏️',
      activeIcon: '✨'
    },
    {
      id: 'learn',
      label: 'Learn',
      icon: '🎯',
      activeIcon: '🏆'
    },
    {
      id: 'profile',
      label: 'Me',
      icon: '👤',
      activeIcon: '🌟'
    }
  ];

  return (
    <div className="fixed bottom-0 left-0 right-0 z-50 bg-white border-t border-gray-200 safe-area-pb">
      <div className="flex justify-around items-center py-2">
        {navItems.map((item) => {
          const isActive = currentView === item.id;

          return (
            <motion.button
              key={item.id}
              onClick={() => onViewChange(item.id)}
              className={`
                flex flex-col items-center justify-center
                min-w-16 min-h-16 px-2 py-2
                rounded-2xl transition-all duration-200
                ${isActive
                  ? 'bg-primary-50 text-primary-600'
                  : 'text-gray-500 hover:text-gray-700'
                }
              `}
              whileTap={{ scale: 0.95 }}
              whileHover={{ scale: 1.05 }}
            >
              {/* Icon */}
              <span className="text-2xl mb-1">
                {isActive ? item.activeIcon : item.icon}
              </span>

              {/* Label */}
              <span className={`
                text-xs font-medium
                ${isActive ? 'text-primary-600' : 'text-gray-500'}
              `}>
                {item.label}
              </span>

              {/* Active indicator */}
              {isActive && (
                <motion.div
                  layoutId="activeTab"
                  className="absolute -top-1 w-1 h-1 bg-primary-500 rounded-full"
                  transition={{ type: "spring", bounce: 0.2, duration: 0.6 }}
                />
              )}
            </motion.button>
          );
        })}
      </div>
    </div>
  );
};

export default BottomNavigation;