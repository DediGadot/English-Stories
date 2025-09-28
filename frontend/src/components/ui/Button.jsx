/**
 * Button Component - Kid-friendly, accessible buttons with Tailwind CSS
 */

import React from 'react';
import { motion } from 'framer-motion';
import { cva } from 'class-variance-authority';

const buttonVariants = cva(
  'inline-flex items-center justify-center rounded-2xl font-medium transition-all duration-200 focus:outline-none focus:ring-4 disabled:opacity-50 disabled:pointer-events-none',
  {
    variants: {
      variant: {
        primary: 'bg-gradient-to-r from-primary-500 to-primary-600 text-white shadow-lg hover:shadow-xl focus:ring-primary-200',
        secondary: 'bg-gradient-to-r from-secondary-500 to-secondary-600 text-white shadow-lg hover:shadow-xl focus:ring-secondary-200',
        success: 'bg-gradient-to-r from-green-500 to-green-600 text-white shadow-lg hover:shadow-xl focus:ring-green-200',
        warning: 'bg-gradient-to-r from-yellow-500 to-yellow-600 text-white shadow-lg hover:shadow-xl focus:ring-yellow-200',
        error: 'bg-gradient-to-r from-red-500 to-red-600 text-white shadow-lg hover:shadow-xl focus:ring-red-200',
        outline: 'border-2 border-primary-500 text-primary-600 bg-white hover:bg-primary-50 focus:ring-primary-200',
        ghost: 'text-primary-600 hover:bg-primary-50 focus:ring-primary-200',
        xp: 'bg-gradient-to-r from-purple-500 to-purple-600 text-white shadow-lg hover:shadow-xl focus:ring-purple-200',
        streak: 'bg-gradient-to-r from-orange-500 to-red-500 text-white shadow-lg hover:shadow-xl focus:ring-orange-200',
      },
      size: {
        sm: 'px-4 py-2 text-sm',
        md: 'px-6 py-3 text-base',
        lg: 'px-8 py-4 text-lg',
        xl: 'px-10 py-5 text-xl',
        icon: 'p-3',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'md',
    },
  }
);

const Button = React.forwardRef(({
  className,
  variant,
  size,
  children,
  animated = true,
  icon,
  loading = false,
  ...props
}, ref) => {
  const ButtonComponent = animated ? motion.button : 'button';

  const animationProps = animated ? {
    whileHover: { scale: 1.05 },
    whileTap: { scale: 0.95 },
    transition: { type: "spring", stiffness: 400, damping: 17 }
  } : {};

  return (
    <ButtonComponent
      className={buttonVariants({ variant, size, className })}
      ref={ref}
      disabled={loading}
      {...animationProps}
      {...props}
    >
      {loading && (
        <svg
          className="mr-2 h-4 w-4 animate-spin"
          xmlns="http://www.w3.org/2000/svg"
          fill="none"
          viewBox="0 0 24 24"
        >
          <circle
            className="opacity-25"
            cx="12"
            cy="12"
            r="10"
            stroke="currentColor"
            strokeWidth="4"
          />
          <path
            className="opacity-75"
            fill="currentColor"
            d="m4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
          />
        </svg>
      )}
      {icon && <span className="mr-2">{icon}</span>}
      {children}
    </ButtonComponent>
  );
});

Button.displayName = 'Button';

export { Button, buttonVariants };