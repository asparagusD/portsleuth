import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default defineConfig([
  globalIgnores(['dist/', 'coverage/', 'src-tauri/', '.claude/', 'design/']),
  {
    files: ['src/**/*.{ts,tsx}', '*.config.ts'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
    ],
    languageOptions: { ecmaVersion: 2022, globals: globals.browser },
    rules: {
      // CLAUDE.md constraint 4: the frontend reaches the backend only through src/lib/api.ts.
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: '@tauri-apps/api/core',
              message: 'Only src/lib/api.ts may import from @tauri-apps/api/core (invoke).',
            },
          ],
          patterns: [
            {
              group: ['@tauri-apps/plugin-shell', '@tauri-apps/plugin-shell/*'],
              message: 'No shell plugin (CLAUDE.md constraint 4).',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/lib/api.ts'],
    rules: { 'no-restricted-imports': 'off' },
  },
  {
    files: ['**/*.{js,mjs}'],
    extends: [js.configs.recommended],
    languageOptions: { ecmaVersion: 2022, sourceType: 'module', globals: globals.node },
  },
]);
