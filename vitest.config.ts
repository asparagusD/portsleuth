import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}', 'tools/**/*.test.mjs'],
    setupFiles: ['src/test/setup.ts'],
    // Vitest empties CSS imports by default; the contrast and motion tests read the
    // stylesheets as ?raw text (C7.2).
    css: { include: [/(tokens|index)\.css/] },
  },
});
