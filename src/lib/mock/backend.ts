// Browser stand-in for the Rust commands, used only by api.ts under `npm run dev` outside
// Tauri. Never bundled into builds (import.meta.env.DEV gate in api.ts; checked by
// tools/check_no_mock.mjs). Pick a fixture with ?fixture=empty|error|large.
import type { AppError, PingResponse, ScanResult } from '../types';
import { type FixtureName, scanFixture } from './fixtures';

/** Artificial latency so loading states are visible. */
export const MOCK_DELAY_MS = 300;

function delay(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, MOCK_DELAY_MS));
}

function currentFixture(): FixtureName {
  const name = new URLSearchParams(window.location.search).get('fixture');
  return name === 'empty' || name === 'error' || name === 'large' ? name : 'default';
}

export async function ping(): Promise<PingResponse> {
  await delay();
  return { ok: true, platform: 'windows', version: '0.1.0-mock' };
}

export async function scanListeningPorts(): Promise<ScanResult> {
  await delay();
  const fixture = currentFixture();
  if (fixture === 'error') {
    const error: AppError = {
      kind: 'scan_failed',
      message: 'Could not list listening ports: mock failure (?fixture=error)',
    };
    throw error;
  }
  return scanFixture(fixture);
}
