/**
 * Card Component - Story cards with hover effects and visual previews
 */

import React from 'react';
import { motion } from 'framer-motion';
import { cva } from 'class-variance-authority';

const cardVariants = cva(
  'bg-white rounded-3xl shadow-lg border border-gray-100 overflow-hidden transition-all duration-300',
  {
    variants: {
      variant: {
        default: 'hover:shadow-2xl hover:scale-105',
        story: 'story-card cursor-pointer hover:shadow-2xl hover:scale-105',
        interactive: 'hover:shadow-xl hover:scale-102 cursor-pointer',
        static: '',
      },
      size: {
        sm: 'p-4',
        md: 'p-6',
        lg: 'p-8',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'md',
    },
  }
);

const Card = React.forwardRef(({
  className,
  variant,
  size,
  children,
  animated = true,
  ...props
}, ref) => {
  const CardComponent = animated ? motion.div : 'div';

  const animationProps = animated ? {
    initial: { opacity: 0, y: 20 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.3 }
  } : {};

  return (
    <CardComponent
      className={cardVariants({ variant, size, className })}
      ref={ref}
      {...animationProps}
      {...props}
    >
      {children}
    </CardComponent>
  );
});

const CardHeader = React.forwardRef(({ className, children, ...props }, ref) => (
  <div
    ref={ref}
    className={`flex flex-col space-y-1.5 p-6 pb-0 ${className || ''}`}
    {...props}
  >
    {children}
  </div>
));

const CardTitle = React.forwardRef(({ className, children, ...props }, ref) => (
  <h3
    ref={ref}
    className={`text-2xl font-semibold leading-none tracking-tight text-gray-900 ${className || ''}`}
    {...props}
  >
    {children}
  </h3>
));

const CardDescription = React.forwardRef(({ className, children, ...props }, ref) => (
  <p
    ref={ref}
    className={`text-sm text-gray-600 leading-relaxed ${className || ''}`}
    {...props}
  >
    {children}
  </p>
));

const CardContent = React.forwardRef(({ className, children, ...props }, ref) => (
  <div
    ref={ref}
    className={`p-6 pt-0 ${className || ''}`}
    {...props}
  >
    {children}
  </div>
));

const CardFooter = React.forwardRef(({ className, children, ...props }, ref) => (
  <div
    ref={ref}
    className={`flex items-center p-6 pt-0 ${className || ''}`}
    {...props}
  >
    {children}
  </div>
));

Card.displayName = 'Card';
CardHeader.displayName = 'CardHeader';
CardTitle.displayName = 'CardTitle';
CardDescription.displayName = 'CardDescription';
CardContent.displayName = 'CardContent';
CardFooter.displayName = 'CardFooter';

export {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
  cardVariants
};