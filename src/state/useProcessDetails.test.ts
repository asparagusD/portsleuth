import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AppError, ProcessDetails } from '../lib/types';
import { useProcessDetails } from './useProcessDetails';

const api = vi.hoisted(() => ({ getProcessDetails: vi.fn() }));
vi.mock('../lib/api', () => api);

// Every call gets its own promise, settled by hand in any order.
type Call = { pid: number; resolve: (d: ProcessDetails) => void; reject: (e: AppError) => void };
let calls: Call[] = [];

const details = (pid: number, name: string): ProcessDetails => ({
  pid,
  processName: name,
  executablePath: null,
  user: null,
  parentPid: null,
  startTime: null,
  metadataStatus: 'partial',
  processIdentity: null,
  limitations: [],
  termination: 'unverifiable',
});

function setup(pid: number | null, refreshKey = 'scan-1', frozen = false) {
  return renderHook((p) => useProcessDetails(p.pid, p.refreshKey, p.frozen), {
    initialProps: { pid, refreshKey, frozen },
  });
}

const settle = (fn: () => void) => act(async () => fn());

beforeEach(() => {
  calls = [];
  api.getProcessDetails
    .mockReset()
    .mockImplementation(
      (pid: number) =>
        new Promise<ProcessDetails>((resolve, reject) => calls.push({ pid, resolve, reject })),
    );
});

describe('useProcessDetails', () => {
  it('is "none" without a PID and never asks the backend', () => {
    const { result } = setup(null);
    expect(result.current).toEqual({ status: 'none' });
    expect(api.getProcessDetails).not.toHaveBeenCalled();
  });

  it('a slower answer for an earlier row never replaces the current row', async () => {
    const { result, rerender } = setup(100);
    rerender({ pid: 200, refreshKey: 'scan-1', frozen: false });
    expect(result.current).toEqual({ status: 'loading' });
    await settle(() => calls[1]!.resolve(details(200, 'b.exe')));
    expect(result.current).toEqual({ status: 'ready', details: details(200, 'b.exe') });
    await settle(() => calls[0]!.resolve(details(100, 'a.exe')));
    expect(result.current).toEqual({ status: 'ready', details: details(200, 'b.exe') });
  });

  it('A → B → A: only the newest request for A may answer', async () => {
    const { result, rerender } = setup(100);
    rerender({ pid: 200, refreshKey: 'scan-1', frozen: false });
    rerender({ pid: 100, refreshKey: 'scan-1', frozen: false });
    expect(calls.map((c) => c.pid)).toEqual([100, 200, 100]);
    await settle(() => calls[0]!.resolve(details(100, 'old.exe')));
    expect(result.current).toEqual({ status: 'loading' });
    await settle(() => calls[1]!.reject({ kind: 'process_not_found', message: 'gone' }));
    expect(result.current).toEqual({ status: 'loading' });
    await settle(() => calls[2]!.resolve(details(100, 'new.exe')));
    expect(result.current).toEqual({ status: 'ready', details: details(100, 'new.exe') });
  });

  it('a new scan refetches in the background, keeping the shown answer meanwhile', async () => {
    const { result, rerender } = setup(100);
    await settle(() => calls[0]!.resolve(details(100, 'a.exe')));
    rerender({ pid: 100, refreshKey: 'scan-2', frozen: false });
    expect(calls).toHaveLength(2);
    expect(result.current).toEqual({ status: 'ready', details: details(100, 'a.exe') });
    const error: AppError = { kind: 'process_not_found', message: 'No process with PID 100' };
    await settle(() => calls[1]!.reject(error));
    expect(result.current).toEqual({ status: 'error', error });
  });

  it('frozen keeps the last answer and stops asking', async () => {
    const { result, rerender } = setup(100);
    await settle(() => calls[0]!.resolve(details(100, 'a.exe')));
    rerender({ pid: 100, refreshKey: 'scan-2', frozen: true });
    expect(calls).toHaveLength(1);
    expect(result.current).toEqual({ status: 'ready', details: details(100, 'a.exe') });
  });

  it('an answer that arrives after unmount writes nothing', async () => {
    const { unmount } = setup(100);
    unmount();
    // Would warn or throw if it tried to set state on the unmounted hook.
    await settle(() => calls[0]!.resolve(details(100, 'a.exe')));
    expect(calls).toHaveLength(1);
  });
});
