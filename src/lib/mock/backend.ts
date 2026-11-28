// Browser stand-in for the Rust commands, used only by api.ts under `npm run dev` outside
// Tauri. Never bundled into builds (import.meta.env.DEV gate in api.ts; checked by
// tools/check_no_mock.mjs). Pick a fixture with ?fixture=empty|error|large|flaky. `flaky`
// answers the first scan with the default data and fails every later one, to show that a
// failed refresh keeps the last results.
import type { AppError, PingResponse, ScanResult } from '../types';
import { type FixtureName, scanFixture } from './fixtures';

/** Artificial latency so loading states are visible. */
export const MOCK_DELAY_MS = 300;

function delay(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, MOCK_DELAY_MS));
}

function currentFixture(): FixtureName {
  const name = new URLSearchParams(window.location.search).get('fixture');
  return name === 'empty' || name === 'error' || name === 'large' || name === 'flaky'
    ? name
    : 'default';
}

export async function ping(): Promise<PingResponse> {
  await delay();
  return { ok: true, platform: 'windows', version: '0.1.0-mock' };
}

/** A browser tab has no minimised state of its own; the page's visibility stands in for it. */
export async function isMainWindowMinimized(): Promise<boolean> {
  return document.visibilityState === 'hidden';
}

let scansAnswered = 0;

/** RFC 3339 UTC to the second, like the Rust backend. */
function nowStamp(): string {
  return new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
}

export async function scanListeningPorts(): Promise<ScanResult> {
  await delay();
  const fixture = currentFixture();
  scansAnswered += 1;
  if (fixture === 'error' || (fixture === 'flaky' && scansAnswered > 1)) {
    const error: AppError = {
      kind: 'scan_failed',
      message: `Could not list listening ports: mock failure (?fixture=${fixture})`,
    };
    throw error;
  }
  // Stamped now, so the relative "Last refreshed" age is meaningful in the browser.
  return {
    ...scanFixture(fixture === 'flaky' ? 'default' : fixture),
    scannedAt: nowStamp(),
  };
}
