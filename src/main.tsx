import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { applyTheme, readThemeChoice } from './state/useTheme';
import './styles/index.css';

// Before anything renders, so the first frame is already in the saved (or system) theme.
applyTheme(readThemeChoice());

const root = ReactDOM.createRoot(document.getElementById('root') as HTMLElement);

// Dev-only token preview: Vite replaces DEV with false in builds, so this branch and its
// dynamic import are dropped (tools/check_no_mock.mjs proves it).
if (
  import.meta.env.DEV &&
  new URLSearchParams(window.location.search).get('preview') === 'token-preview'
) {
  void import('./dev/TokenPreview').then(({ default: TokenPreview }) =>
    root.render(
      <React.StrictMode>
        <TokenPreview />
      </React.StrictMode>,
    ),
  );
} else {
  root.render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  );
}
