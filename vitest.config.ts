import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['src/test/setup.ts'],
    // Vitest empties CSS imports by default; the contrast test reads tokens.css?raw (C7.2).
    css: { include: [/tokens\.css/] },
  },
});
