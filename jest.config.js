/** @type {import('jest').Config} */
module.exports = {
  // Plain jest-expo preset (not jest-expo/universal): see PLAN.md M0.
  preset: 'jest-expo',
  // Only *.test.ts(x). Guarded by src/domain/__tests__/sentinel.frozen.ts.
  testMatch: ['**/*.test.ts?(x)'],
  testPathIgnorePatterns: ['/node_modules/', '<rootDir>/e2e/', '<rootDir>/dist/'],
  modulePathIgnorePatterns: ['<rootDir>/dist/'],
};
