const explicitTypeRules = require('../../scripts/lint/explicitTypeRules.cjs');
const { functionSizeExemption } = require('../../scripts/lint/functionSizeRules.cjs');

module.exports = {
  root: true,
  env: {
    es2022: true,
    node: true,
  },
  parser: '@typescript-eslint/parser',
  parserOptions: {
    ecmaVersion: 'latest',
    sourceType: 'module',
  },
  plugins: ['@typescript-eslint'],
  extends: ['eslint:recommended', 'plugin:@typescript-eslint/recommended'],
  ignorePatterns: ['node_modules'],
  rules: {
    ...explicitTypeRules,
    ...functionSizeExemption,
    'no-restricted-syntax': 'off',
    '@typescript-eslint/no-explicit-any': 'error',
    '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', ignoreRestSiblings: true }],
  },
};
