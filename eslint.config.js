import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import prettier from 'eslint-config-prettier';
import { createNodeResolver, importX } from 'eslint-plugin-import-x';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';

/** Server module layers that must stay private to their module (ARCHITECTURE 6.2). */
const PRIVATE_LAYER = '(repository|service|controller|routes)\\.js$';

export default defineConfig([
  globalIgnores(['**/node_modules/', '**/dist/', '**/coverage/', 'uploads/', 'backups/']),

  js.configs.recommended,
  importX.flatConfigs.recommended,
  {
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: globals.node,
    },
    settings: {
      'import-x/resolver-next': [createNodeResolver()],
    },
    rules: {
      'no-console': 'error',
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', ignoreRestSiblings: true }],
      'prefer-const': 'error',
      eqeqeq: ['error', 'always', { null: 'ignore' }],
      'import-x/no-default-export': 'off',
      'import-x/order': [
        'error',
        {
          groups: ['builtin', 'external', 'internal', ['parent', 'sibling', 'index']],
          'newlines-between': 'always',
          alphabetize: { order: 'asc', caseInsensitive: true },
        },
      ],
    },
  },

  // Server: modules talk to each other only through modules/<name>/index.js.
  {
    files: ['apps/server/**/*.js'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: `(^|/)modules/[^/]+/[^/]+\\.${PRIVATE_LAYER}`,
              message: 'Import another module only through its index.js (ARCHITECTURE 6.2).',
            },
            {
              regex: `^\\.\\./[^/]+/[^/]+\\.${PRIVATE_LAYER}`,
              message: 'Import another module only through its index.js (ARCHITECTURE 6.2).',
            },
          ],
        },
      ],
    },
  },

  // Shared package: pure rules, no dependency on either app.
  {
    files: ['packages/shared/**/*.js'],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/apps/**', '@autolink/server', '@autolink/client'],
              message: '@autolink/shared must not import app code.',
            },
          ],
        },
      ],
    },
  },

  // Client: browser, JSX, React hooks rules.
  {
    files: ['apps/client/**/*.{js,jsx}'],
    ignores: ['apps/client/vite.config.js'],
    languageOptions: {
      globals: globals.browser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      ...reactHooks.configs.flat.recommended.rules,
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/apps/server/**', '@autolink/server'],
              message: 'The client talks to the server only over HTTP.',
            },
          ],
        },
      ],
    },
  },

  prettier,
]);
