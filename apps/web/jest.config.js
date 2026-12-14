const nextJest = require('next/jest');

const createJestConfig = nextJest({
  dir: './',
});

const customJestConfig = {
  testEnvironment: 'jest-environment-jsdom',
  roots: ['<rootDir>/tests', '<rootDir>/src'],
  setupFilesAfterEnv: ['<rootDir>/jest.setup.js'],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
  },
  testPathIgnorePatterns: [
    '/node_modules/',
    '/.next/',
    '/tests/e2e/',
    '/tests/fullstack/',
  ],
  modulePathIgnorePatterns: ['<rootDir>/.next/'],
  collectCoverage: true,
  collectCoverageFrom: [
    '<rootDir>/src/**/*.{ts,tsx}',
    '!<rootDir>/src/**/*.d.ts',
    '!<rootDir>/src/app/**/*.{ts,tsx}',
    '!<rootDir>/src/features/**/views/**/*.{ts,tsx}',
    '!<rootDir>/src/shared/layout/**/*.{ts,tsx}',
    '!<rootDir>/src/shared/ui/**/*.{ts,tsx}',
    '<rootDir>/src/features/projects/detail/views/project-env-panel.tsx',
    '<rootDir>/src/features/workflows/studio/views/workflow-current-tab.tsx',
  ],
  coverageReporters: ['text', 'lcov', 'json-summary'],
  coverageThreshold: {
    global: {
      branches: 47,
      functions: 42,
      lines: 50,
      statements: 47,
    },
  },
};

module.exports = createJestConfig(customJestConfig);
