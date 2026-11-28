import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import tauriConf from './src-tauri/tauri.conf.json' with { type: 'json' };

// Dev only: Vite injects CSS as <style> tags, which `style-src 'self'` blocks. With this nonce
// Vite tags them and devCsp allows exactly this one nonce (security_baseline.rs checks both).
// Builds emit linked .css files, so the production CSP stays 'self' only.
export const DEV_STYLE_NONCE = 'portsleuth-dev-style';

// https://vite.dev/config/
export default defineConfig(({ command }) => ({
  plugins: [react(), tailwindcss()],
  // Keep Rust compiler errors visible in the `tauri dev` terminal.
  clearScreen: false,
  html: command === 'serve' ? { cspNonce: DEV_STYLE_NONCE } : undefined,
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
}));
