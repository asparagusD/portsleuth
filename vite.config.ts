import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tauriConf from './src-tauri/tauri.conf.json' with { type: 'json' };

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // Keep Rust compiler errors visible in the `tauri dev` terminal.
  clearScreen: false,
  build: {
    // Emit every asset as a file: the CSP allows images and fonts from 'self' only, not data: URIs.
    assetsInlineLimit: 0,
  },
  server: {
    // tauri.conf.json devUrl points here; fail instead of drifting to another port.
    port: 1420,
    strictPort: true,
    // In dev the webview loads this server directly and Tauri injects no CSP, so the dev
    // server sends devCsp itself. Production builds get `csp` from Tauri. no-store keeps the
    // webview from reusing a page that carries an older policy.
    headers: {
      'Content-Security-Policy': tauriConf.app.security.devCsp,
      'Cache-Control': 'no-store',
    },
    watch: {
      ignored: ['**/src-tauri/**'],
    },
  },
});
