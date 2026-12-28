/*
 * For a detailed explanation regarding each configuration property, visit:
 * https://jestjs.io/docs/configuration
 */

process.env.NODE_ENV = 'test';

const shared = {
  preset: 'ts-jest',
  clearMocks: true,
  injectGlobals: true,
  testEnvironment: 'node',
  testMatch: ['**/__tests__/**/*.ts?(x)', '**/?(*.)+(spec|test).ts?(x)'],
};

/** @type {import('jest').Config} */
const config = {
  projects: [
    { ...shared, displayName: 'server', rootDir: './src' },
    {
      ...shared,
      displayName: 'ui',
      rootDir: './ui/src',
      moduleNameMapper: { '^@/(.*)$': '<rootDir>/$1' },
      transform: {
        '^.+\\.tsx?$': ['ts-jest', { tsconfig: './ui/tsconfig.jest.json' }],
      },
    },
  ],
};

module.exports = config;
