/**
 * Jest Configuration for English Stories Frontend Tests
 *
 * Comprehensive test configuration covering:
 * - Unit tests for components and services
 * - Integration tests with API mocking
 * - Performance testing
 * - Accessibility testing
 * - Coverage reporting
 */

module.exports = {
  // Test environment
  testEnvironment: 'jsdom',

  // Setup files
  setupFilesAfterEnv: [
    '<rootDir>/frontend/src/tests/setup.js'
  ],

  // Test file patterns
  testMatch: [
    '<rootDir>/frontend/src/**/__tests__/**/*.(js|jsx|ts|tsx)',
    '<rootDir>/frontend/src/**/?(*.)(test|spec).(js|jsx|ts|tsx)'
  ],

  // Module name mapping for imports
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/frontend/src/$1',
    '^@components/(.*)$': '<rootDir>/frontend/src/components/$1',
    '^@services/(.*)$': '<rootDir>/frontend/src/services/$1',
    '^@utils/(.*)$': '<rootDir>/frontend/src/utils/$1',
    '^@tests/(.*)$': '<rootDir>/frontend/src/tests/$1',
    '\\.(css|less|scss|sass)$': 'identity-obj-proxy',
    '\\.(jpg|jpeg|png|gif|eot|otf|webp|svg|ttf|woff|woff2|mp4|webm|wav|mp3|m4a|aac|oga)$': '<rootDir>/frontend/src/tests/__mocks__/fileMock.js',
    '^axios$': '<rootDir>/frontend/src/tests/__mocks__/axios.js',
    '^msw$': '<rootDir>/frontend/src/tests/__mocks__/msw.js'
  },

  // Transform files
  transform: {
    '^.+\\.(js|jsx|ts|tsx)$': ['babel-jest', {
      presets: [
        ['@babel/preset-env', { targets: { node: 'current' } }],
        ['@babel/preset-react', { runtime: 'automatic' }],
        '@babel/preset-typescript'
      ]
    }]
  },

  // Transform ignore patterns
  transformIgnorePatterns: [
    'node_modules/(?!(axios|msw|@bundled-es-modules)/)'
  ],

  // Module file extensions
  moduleFileExtensions: [
    'js',
    'jsx',
    'ts',
    'tsx',
    'json',
    'node'
  ],

  // Coverage configuration
  collectCoverage: true,
  collectCoverageFrom: [
    'frontend/src/**/*.{js,jsx,ts,tsx}',
    '!frontend/src/**/*.d.ts',
    '!frontend/src/index.js',
    '!frontend/src/reportWebVitals.js',
    '!frontend/src/tests/**/*',
    '!frontend/src/**/*.stories.*',
    '!frontend/src/**/*.test.*',
    '!frontend/src/**/__tests__/**/*'
  ],

  coverageDirectory: 'frontend/coverage',

  coverageReporters: [
    'text',
    'text-summary',
    'html',
    'lcov',
    'json'
  ],

  coverageThreshold: {
    global: {
      branches: 85,
      functions: 90,
      lines: 90,
      statements: 90
    },
    // Component-specific thresholds
    'frontend/src/components/': {
      branches: 90,
      functions: 95,
      lines: 95,
      statements: 95
    },
    'frontend/src/services/': {
      branches: 95,
      functions: 95,
      lines: 95,
      statements: 95
    }
  },

  // Test timeout
  testTimeout: 10000,

  // Performance monitoring
  maxWorkers: '50%',

  // Verbose output for debugging
  verbose: true,

  // Error handling
  bail: false,
  errorOnDeprecated: true,

  // Watch mode settings
  watchPlugins: [
    'jest-watch-typeahead/filename',
    'jest-watch-typeahead/testname'
  ],

  // Test result processors
  reporters: [
    'default',
    ['jest-junit', {
      outputDirectory: 'frontend/test-results',
      outputName: 'junit.xml',
      suiteNameTemplate: '{filepath}',
      classNameTemplate: '{classname}',
      titleTemplate: '{title}'
    }],
    ['jest-html-reporter', {
      pageTitle: 'English Stories Frontend Test Report',
      outputPath: 'frontend/test-results/test-report.html',
      includeFailureMsg: true,
      includeSuiteFailure: true
    }]
  ],

  // Global variables for tests
  globals: {
    'ts-jest': {
      tsconfig: 'frontend/tsconfig.json'
    }
  },

  // Test environment options
  testEnvironmentOptions: {
    customExportConditions: [''],
  },

  // Mock configuration
  clearMocks: true,
  restoreMocks: true,
  resetMocks: false,

  // Snapshot settings
  snapshotSerializers: [
    'enzyme-to-json/serializer'
  ],

  // Test categories using projects
  projects: [
    {
      displayName: 'unit',
      testMatch: [
        '<rootDir>/frontend/src/tests/components/**/*.test.(js|jsx)',
        '<rootDir>/frontend/src/tests/services/**/*.test.(js|jsx)',
        '<rootDir>/frontend/src/tests/utils/**/*.test.(js|jsx)'
      ],
      testTimeout: 5000
    },
    {
      displayName: 'integration',
      testMatch: [
        '<rootDir>/frontend/src/tests/integration/**/*.test.(js|jsx)'
      ],
      testTimeout: 15000,
      setupFilesAfterEnv: [
        '<rootDir>/frontend/src/tests/setup.js',
        '<rootDir>/frontend/src/tests/integration/setup.js'
      ]
    },
    {
      displayName: 'performance',
      testMatch: [
        '<rootDir>/frontend/src/tests/performance/**/*.test.(js|jsx)'
      ],
      testTimeout: 30000
    }
  ]
};