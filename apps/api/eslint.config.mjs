// @ts-check
import path from 'node:path';

import eslint from '@eslint/js';
import oxlint from 'eslint-plugin-oxlint';
import globals from 'globals';
import tseslint from 'typescript-eslint';

import comments from '../../scripts/comments/eslint-plugin.mjs';

export default tseslint.config(
  {
    ignores: ['**/*.js', '**/*.cjs', '**/*.mjs'],
    linterOptions: {
      reportUnusedDisableDirectives: 'off',
    },
  },
  eslint.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked,
  {
    languageOptions: {
      globals: {
        ...globals.node,
        ...globals.jest,
      },
      parserOptions: {
        emitDecoratorMetadata: true,
        experimentalDecorators: true,
      },
    },
  },
  {
    rules: {
      '@typescript-eslint/consistent-type-imports': [
        'error',
        { prefer: 'type-imports' },
      ],
    },
  },
  {
    files: ['**/*.spec.ts'],
    rules: {
      '@typescript-eslint/consistent-type-imports': 'off',
    },
  },
  {
    plugins: { alphaci: comments },
    rules: { 'alphaci/no-comments': 'error' },
  },
  ...(await oxlint.buildFromConfigFile(
    path.join(import.meta.dirname, '.oxlintrc.json'),
    { typeAware: true, withNursery: true },
  )),
);
