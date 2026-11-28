import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { isMainWindowMinimized, ping, scanListeningPorts } from './api';

// Hoisted so the test never imports @tauri-apps/api/core (lint allows that only in api.ts).
const tauri = vi.hoisted(() => ({ invoke: vi.fn(), isTauri: vi.fn() }));
vi.mock('@tauri-apps/api/core', () => tauri);

function setFixture(name: string | null) {
  window.history.replaceState(null, '', name ? `/?fixture=${name}` : '/');
}

describe('inside Tauri', () => {
  beforeEach(() => {
    tauri.invoke.mockReset();
    tauri.isTauri.mockReturnValue(true);
  });

  it('ping calls the ping command and returns its response', async () => {
    tauri.invoke.mockResolvedValue({ ok: true, platform: 'windows', version: '0.1.0' });
    await expect(ping()).resolves.toEqual({ ok: true, platform: 'windows', version: '0.1.0' });
    expect(tauri.invoke).toHaveBeenCalledWith('ping');
  });

  it('scanListeningPorts calls the scan command', async () => {
    const result = {
      sockets: [],
      scannedAt: 'now',
      platform: 'windows',
      warnings: [],
      durationMs: 3,
    };
    tauri.invoke.mockResolvedValue(result);
    await expect(scanListeningPorts()).resolves.toEqual(result);
    expect(tauri.invoke).toHaveBeenCalledWith('scan_listening_ports');
  });

  it('isMainWindowMinimized calls its command and returns the boolean', async () => {
    tauri.invoke.mockResolvedValue(true);
    await expect(isMainWindowMinimized()).resolves.toBe(true);
    expect(tauri.invoke).toHaveBeenCalledWith('is_main_window_minimized');
  });

  it('passes a backend AppError through unchanged', async () => {
    const backendError = {
      kind: 'not_implemented',
      message: 'Linux support is not implemented yet',
    };
    tauri.invoke.mockRejectedValue(backendError);
    await expect(ping()).rejects.toEqual(backendError);
  });

  it('wraps a bridge failure as an ipc AppError', async () => {
    tauri.invoke.mockRejectedValue('Command ping not found');
    await expect(ping()).rejects.toEqual({ kind: 'ipc', message: 'Command ping not found' });
  });
});

describe('in a plain browser (mock backend)', () => {
  // Load the dynamically imported mock once up front, so fake timers measure only its delay.
  beforeAll(async () => {
    await import('./mock/backend');
  });

  beforeEach(() => {
    tauri.invoke.mockReset();
    tauri.isTauri.mockReturnValue(false);
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    setFixture(null);
  });

  it('ping answers from the mock after the 300 ms delay, without invoke', async () => {
    let settled = false;
    const reply = ping().finally(() => (settled = true));
    await vi.advanceTimersByTimeAsync(299);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await expect(reply).resolves.toEqual({ ok: true, platform: 'windows', version: '0.1.0-mock' });
    expect(tauri.invoke).not.toHaveBeenCalled();
  });

  it('scanListeningPorts returns the default fixture', async () => {
    const scan = scanListeningPorts();
    await vi.advanceTimersByTimeAsync(300);
    const result = await scan;
    expect(result.sockets.map((s) => s.port)).toContain(3000);
    expect(tauri.invoke).not.toHaveBeenCalled();
  });

  it('?fixture=empty returns no sockets', async () => {
    setFixture('empty');
    const scan = scanListeningPorts();
    await vi.advanceTimersByTimeAsync(300);
    expect((await scan).sockets).toEqual([]);
  });

  it('?fixture=error rejects with a scan_failed AppError', async () => {
    setFixture('error');
    const scan = scanListeningPorts();
    const assertion = expect(scan).rejects.toMatchObject({ kind: 'scan_failed' });
    await vi.advanceTimersByTimeAsync(300);
    await assertion;
  });

  it('?fixture=large returns 250 sockets', async () => {
    setFixture('large');
    const scan = scanListeningPorts();
    await vi.advanceTimersByTimeAsync(300);
    expect((await scan).sockets).toHaveLength(250);
  });
});
