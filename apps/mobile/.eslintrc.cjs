const explicitTypeRules = require('../../scripts/lint/explicitTypeRules.cjs');
const { functionSizeLimits, functionSizeExemption } = require('../../scripts/lint/functionSizeRules.cjs');

module.exports = {
  root: true,
  parser: '@typescript-eslint/parser',
  parserOptions: { ecmaVersion: 2022, sourceType: 'module' },
  plugins: ['@typescript-eslint'],
  extends: ['eslint:recommended', 'plugin:@typescript-eslint/recommended'],
  env: { browser: true, worker: true, es2022: true },
  ignorePatterns: ['dist/', 'node_modules/', 'public/'],
  rules: {
    '@typescript-eslint/no-unused-vars': ['warn', { argsIgnorePattern: '^_' }],
    '@typescript-eslint/no-explicit-any': 'error',
    ...explicitTypeRules,
    ...functionSizeLimits,
  },
  overrides: [
    {
      files: ['src/**/*.tsx', 'src/worker/mobileEngineHost.ts', 'test/**'],
      rules: { ...functionSizeExemption },
    },
    {
      files: ['test/**'],
      rules: { 'no-restricted-syntax': 'off' },
    },
  ],
};
