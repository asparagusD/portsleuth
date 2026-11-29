import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getProcessDetails,
  isMainWindowMinimized,
  ping,
  scanListeningPorts,
  terminateProcess,
} from './api';
import type { ProcessIdentity } from './types';

// Hoisted so the test never imports @tauri-apps/api/core (lint allows that only in api.ts).
const tauri = vi.hoisted(() => ({ invoke: vi.fn(), isTauri: vi.fn() }));
vi.mock('@tauri-apps/api/core', () => tauri);

function setFixture(name: string | null) {
  window.history.replaceState(null, '', name ? `/?fixture=${name}` : '/');
}

const NODE_IDENTITY: ProcessIdentity = {
  pid: 18452,
  startTime: '2026-11-29T08:14:03Z',
  exePath: 'C:\\Program Files\\nodejs\\node.exe',
};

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

  it('getProcessDetails sends the PID to its command', async () => {
    const details = { pid: 18452, limitations: [] };
    tauri.invoke.mockResolvedValue(details);
    await expect(getProcessDetails(18452)).resolves.toEqual(details);
    expect(tauri.invoke).toHaveBeenCalledWith('get_process_details', { pid: 18452 });
  });

  it('terminateProcess sends only the PID and the expected identity', async () => {
    const result = {
      success: true,
      outcome: 'terminated',
      message: 'Terminated node.exe (PID 18452).',
    };
    tauri.invoke.mockResolvedValue(result);
    await expect(terminateProcess(18452, NODE_IDENTITY)).resolves.toEqual(result);
    expect(tauri.invoke).toHaveBeenCalledWith('terminate_process', {
      pid: 18452,
      expected: NODE_IDENTITY,
    });
    expect(tauri.invoke).toHaveBeenCalledTimes(1);
  });

  it('passes a backend AppError through unchanged, detail included', async () => {
    const backendError = {
      kind: 'scan_failed',
      message: 'Windows did not return the list of listening ports.',
      detail: 'GetExtendedTcpTable (IPv4) failed with Windows error 87.',
    };
    tauri.invoke.mockRejectedValue(backendError);
    await expect(ping()).rejects.toEqual(backendError);
  });

  it('wraps a bridge failure as an ipc AppError with the raw text only as detail', async () => {
    tauri.invoke.mockRejectedValue('Command ping not found');
    await expect(ping()).rejects.toEqual({
      kind: 'ipc',
      message: 'PortSleuth’s window could not reach its backend.',
      detail: 'Command ping not found',
    });
    tauri.invoke.mockRejectedValue(new Error('IPC connection lost'));
    await expect(ping()).rejects.toMatchObject({ kind: 'ipc', detail: 'IPC connection lost' });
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

  it('?fixture=large returns 500 sockets (250 rows)', async () => {
    setFixture('large');
    const scan = scanListeningPorts();
    await vi.advanceTimersByTimeAsync(300);
    expect((await scan).sockets).toHaveLength(500);
  });

  it('getProcessDetails explains missing fields and rejects PID 0 and unknown PIDs', async () => {
    const pending = Promise.all([
      getProcessDetails(4),
      getProcessDetails(3120),
      getProcessDetails(18452),
    ]);
    const unknown = expect(getProcessDetails(999)).rejects.toMatchObject({
      kind: 'process_not_found',
    });
    const zero = expect(getProcessDetails(0)).rejects.toMatchObject({ kind: 'invalid_pid' });
    await vi.advanceTimersByTimeAsync(300);
    const [system, denied, node] = await pending;
    expect(system.limitations).toEqual([
      'Executable path unavailable: PID 4 is the Windows kernel, which has no executable file.',
    ]);
    expect(denied.limitations).toHaveLength(5);
    expect(denied.limitations[1]).toMatch(/^Executable path unavailable: Windows denied access/);
    expect(node.limitations).toEqual([]);
    await unknown;
    await zero;
    expect(tauri.invoke).not.toHaveBeenCalled();
  });

  it('terminateProcess terminates a fixture process whose identity matches', async () => {
    const identity = (await scanAfterDelay()).sockets.find((x) => x.pid === 18452)?.processIdentity;
    expect(identity).toBeTruthy();
    const pending = terminateProcess(18452, identity as ProcessIdentity);
    await vi.advanceTimersByTimeAsync(300);
    expect(await pending).toEqual({
      success: true,
      outcome: 'terminated',
      message: 'Terminated node.exe (PID 18452).',
    });
    expect(tauri.invoke).not.toHaveBeenCalled();
  });

  it('terminateProcess refuses an identity that no longer matches, or a gone PID', async () => {
    const changed = terminateProcess(18452, {
      ...NODE_IDENTITY,
      startTime: '2000-01-01T00:00:00Z',
    });
    const gone = terminateProcess(999, { ...NODE_IDENTITY, pid: 999 });
    await vi.advanceTimersByTimeAsync(300);
    expect(await changed).toEqual({
      success: false,
      outcome: 'identity_changed',
      message:
        'PID 18452 now belongs to a different process than the one you selected. Nothing was terminated.',
    });
    expect(await gone).toEqual({
      success: false,
      outcome: 'already_exited',
      message: 'node.exe (PID 999) is no longer running, so there was nothing to terminate.',
    });
  });

  it('?terminate=denied answers like Windows refusing access', async () => {
    window.history.replaceState(null, '', '/?terminate=denied');
    const pending = terminateProcess(18452, NODE_IDENTITY);
    await vi.advanceTimersByTimeAsync(300);
    expect((await pending).message).toMatch(/PortSleuth does not elevate itself\. To end it/);
  });
});

async function scanAfterDelay() {
  const scan = scanListeningPorts();
  await vi.advanceTimersByTimeAsync(300);
  return scan;
}
