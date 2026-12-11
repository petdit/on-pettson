/** @type {import('jest').Config} */
module.exports = {
  // Plain jest-expo preset (not jest-expo/universal): see PLAN.md M0.
  preset: 'jest-expo',
  // Reanimated 4 + worklets: resolve their web implementations in jest (the native ones need
  // the JSI module). Only rewrites requests inside / for those two packages.
  resolver: 'react-native-reanimated/jest/resolver',
  setupFilesAfterEnv: ['<rootDir>/jest-setup.js'],
  // Only *.test.ts(x). Guarded by src/domain/__tests__/sentinel.frozen.ts.
  testMatch: ['**/*.test.ts?(x)'],
  testPathIgnorePatterns: ['/node_modules/', '<rootDir>/e2e/', '<rootDir>/dist/'],
  modulePathIgnorePatterns: ['<rootDir>/dist/'],
};
