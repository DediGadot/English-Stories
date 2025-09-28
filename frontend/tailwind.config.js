/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./src/**/*.{js,jsx,ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        primary: {
          50: '#eff6ff',
          100: '#dbeafe',
          200: '#bfdbfe',
          300: '#93c5fd',
          400: '#60a5fa',
          500: '#4A90E2',
          600: '#357AB7',
          700: '#1d4ed8',
          800: '#1e40af',
          900: '#1e3a8a',
        },
        secondary: {
          50: '#fffbeb',
          100: '#fef3c7',
          200: '#fde68a',
          300: '#fcd34d',
          400: '#fbbf24',
          500: '#F5A623',
          600: '#D4941A',
          700: '#a16207',
          800: '#92400e',
          900: '#78350f',
        },
        success: '#28A745',
        warning: '#FD7E14',
        error: '#DC3545',
        xp: '#6F42C1',
        streak: '#FF6B35',
      },
      fontFamily: {
        sans: ['Inter', 'Atkinson Hyperlegible', 'system-ui', 'sans-serif'],
        reading: ['Lexend', 'OpenDyslexic', 'Comic Neue', 'sans-serif'],
        display: ['Fredoka One', 'Nunito', 'sans-serif'],
      },
      fontSize: {
        'child-xs': ['0.75rem', { lineHeight: '1.5' }],
        'child-sm': ['0.875rem', { lineHeight: '1.6' }],
        'child-base': ['1rem', { lineHeight: '1.6' }],
        'child-lg': ['1.125rem', { lineHeight: '1.7' }],
        'child-xl': ['1.25rem', { lineHeight: '1.7' }],
      },
      spacing: {
        '18': '4.5rem',
        '88': '22rem',
      },
      borderRadius: {
        '4xl': '2rem',
      },
      animation: {
        'bounce-in': 'bounceIn 0.6s cubic-bezier(0.68, -0.55, 0.265, 1.55)',
        'fade-in': 'fadeIn 0.3s ease-out',
        'slide-up': 'slideUp 0.3s ease-out',
      },
      keyframes: {
        bounceIn: {
          '0%': { transform: 'scale(0.3)', opacity: '0' },
          '50%': { transform: 'scale(1.05)' },
          '70%': { transform: 'scale(0.9)' },
          '100%': { transform: 'scale(1)', opacity: '1' },
        },
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        slideUp: {
          '0%': { transform: 'translateY(10px)', opacity: '0' },
          '100%': { transform: 'translateY(0)', opacity: '1' },
        },
      },
    },
  },
  plugins: [
    require('@tailwindcss/forms'),
    require('@tailwindcss/typography'),
  ],
}