// https://docs.expo.dev/guides/using-eslint/
const { defineConfig, globalIgnores } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  globalIgnores([
    'dist/**',
    'node_modules/**',
    'artifacts/**',
    'test-results/**',
    'playwright-report/**',
    'blob-report/**',
    'playwright/.cache/**',
    '.expo/**',
    'web-build/**',
    'coverage/**',
    'runs/**',
    'expo-env.d.ts',
  ]),
  expoConfig,
]);
