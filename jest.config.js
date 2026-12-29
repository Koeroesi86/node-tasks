/*
 * For a detailed explanation regarding each configuration property, visit:
 * https://jestjs.io/docs/configuration
 */

process.env.NODE_ENV = 'test';

// SWC only strips the types; `npm run test:types` checks them.
const transform = {
  '^.+\\.tsx?$': [
    '@swc/jest',
    {
      jsc: {
        parser: { syntax: 'typescript', tsx: true },
        transform: { react: { runtime: 'automatic' } },
      },
    },
  ],
};

const shared = {
  transform,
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
    },
  ],
};

module.exports = config;
