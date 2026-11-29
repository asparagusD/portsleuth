import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { scanFixture } from '../lib/mock/fixtures';
import type { AppError, ScanResult } from '../lib/types';
import { INITIAL_SCAN_STATE, type ScanState, scanReducer, useScan } from './useScan';

const T0 = '2026-11-29T10:00:00.000Z';
const T1 = '2026-11-29T10:00:05.000Z';
const RESULT = scanFixture('default');
const EMPTY = scanFixture('empty');
const BOOM: AppError = { kind: 'scan_failed', message: 'boom' };

/** Runs a list of actions from the initial state. */
function run(...actions: Parameters<typeof scanReducer>[1][]): ScanState {
  return actions.reduce(scanReducer, INITIAL_SCAN_STATE);
}

/** A promise the test settles by hand. */
function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('scanReducer', () => {
  it('starts idle with nothing read', () => {
    expect(INITIAL_SCAN_STATE).toEqual({
      phase: 'idle',
      result: null,
      error: null,
      lastSuccessfulScanAt: null,
      lastAttemptAt: null,
    });
  });

  it('idle → loading on the first scan, recording the attempt time', () => {
    const s = run({ type: 'started', at: T0 });
    expect(s.phase).toBe('loading');
    expect(s.lastAttemptAt).toBe(T0);
    expect(s.result).toBeNull();
  });

  it('loading → success stores the result and its scan time', () => {
    const s = run({ type: 'started', at: T0 }, { type: 'succeeded', result: RESULT });
    expect(s.phase).toBe('success');
    expect(s.result).toBe(RESULT);
    expect(s.error).toBeNull();
    expect(s.lastSuccessfulScanAt).toBe(RESULT.scannedAt);
  });

  it('loading → error with no results to keep', () => {
    const s = run({ type: 'started', at: T0 }, { type: 'failed', error: BOOM });
    expect(s.phase).toBe('error');
    expect(s.error).toEqual(BOOM);
    expect(s.result).toBeNull();
    expect(s.lastSuccessfulScanAt).toBeNull();
  });

  it('success → refreshing keeps the previous results visible', () => {
    const s = run(
      { type: 'started', at: T0 },
      { type: 'succeeded', result: RESULT },
      { type: 'started', at: T1 },
    );
    expect(s.phase).toBe('refreshing');
    expect(s.result).toBe(RESULT);
    expect(s.lastAttemptAt).toBe(T1);
  });

  it('refreshing → success replaces the results', () => {
    const s = run(
      { type: 'started', at: T0 },
      { type: 'succeeded', result: RESULT },
      { type: 'started', at: T1 },
      { type: 'succeeded', result: EMPTY },
    );
    expect(s.phase).toBe('success');
    expect(s.result).toBe(EMPTY);
    expect(s.lastSuccessfulScanAt).toBe(EMPTY.scannedAt);
  });

  it('error after success keeps data and exposes the error separately', () => {
    const s = run(
      { type: 'started', at: T0 },
      { type: 'succeeded', result: RESULT },
      { type: 'started', at: T1 },
      { type: 'failed', error: BOOM },
    );
    expect(s.phase).toBe('error');
    expect(s.result).toBe(RESULT);
    expect(s.error).toEqual(BOOM);
    expect(s.lastSuccessfulScanAt).toBe(RESULT.scannedAt);
    expect(s.lastAttemptAt).toBe(T1);
  });

  it('error → refreshing (retry) keeps the kept data and the error until it resolves', () => {
    const s = run(
      { type: 'started', at: T0 },
      { type: 'succeeded', result: RESULT },
      { type: 'started', at: T0 },
      { type: 'failed', error: BOOM },
      { type: 'started', at: T1 },
    );
    expect(s.phase).toBe('refreshing');
    expect(s.result).toBe(RESULT);
    expect(s.error).toEqual(BOOM);
  });

  it('error → loading (retry) when no scan ever succeeded', () => {
    const s = run(
      { type: 'started', at: T0 },
      { type: 'failed', error: BOOM },
      { type: 'started', at: T1 },
    );
    expect(s.phase).toBe('loading');
  });

  it('a success after an error clears the error', () => {
    const s = run(
      { type: 'started', at: T0 },
      { type: 'failed', error: BOOM },
      { type: 'started', at: T1 },
      { type: 'succeeded', result: RESULT },
    );
    expect(s.phase).toBe('success');
    expect(s.error).toBeNull();
  });

  it('ignores a start while a scan is in flight (same state object)', () => {
    const loading = run({ type: 'started', at: T0 });
    expect(scanReducer(loading, { type: 'started', at: T1 })).toBe(loading);
    const refreshing = run(
      { type: 'started', at: T0 },
      { type: 'succeeded', result: RESULT },
      { type: 'started', at: T0 },
    );
    expect(scanReducer(refreshing, { type: 'started', at: T1 })).toBe(refreshing);
  });

  it('ignores an outcome when no scan is in flight', () => {
    const idle = INITIAL_SCAN_STATE;
    expect(scanReducer(idle, { type: 'succeeded', result: RESULT })).toBe(idle);
    const done = run({ type: 'started', at: T0 }, { type: 'succeeded', result: RESULT });
    expect(scanReducer(done, { type: 'failed', error: BOOM })).toBe(done);
  });
});

describe('useScan', () => {
  it('scans once on mount and derives binding groups and summary counts', async () => {
    const scanner = vi.fn().mockResolvedValue(RESULT);
    const { result } = renderHook(() => useScan({ scanner, now: () => T0 }));
    expect(result.current.isScanning).toBe(true);
    expect(result.current.groups).toEqual([]);
    expect(result.current.summary).toBeNull();
    await waitFor(() => expect(result.current.state.phase).toBe('success'));
    expect(scanner).toHaveBeenCalledTimes(1);
    expect(result.current.isScanning).toBe(false);
    expect(result.current.state.lastAttemptAt).toBe(T0);
    expect(result.current.groups).toHaveLength(6);
    expect(result.current.summary).toMatchObject({
      listeningSockets: 7,
      uniquePorts: 6,
      uniqueProcesses: 5,
    });
  });

  it('second refresh during a scan is ignored', async () => {
    const first = deferred<ScanResult>();
    const scanner = vi.fn().mockReturnValueOnce(first.promise);
    const { result } = renderHook(() => useScan({ scanner, now: () => T0 }));
    expect(result.current.isScanning).toBe(true);
    await act(async () => {
      await result.current.scan();
      await result.current.scan();
    });
    expect(scanner).toHaveBeenCalledTimes(1);
    await act(async () => first.resolve(RESULT));
    expect(result.current.state.phase).toBe('success');
    expect(result.current.isScanning).toBe(false);
  });

  it('a refresh after a failure keeps the earlier results and reports the error', async () => {
    const scanner = vi.fn().mockResolvedValueOnce(RESULT).mockRejectedValueOnce(BOOM);
    const { result } = renderHook(() => useScan({ scanner, now: () => T1 }));
    await waitFor(() => expect(result.current.state.phase).toBe('success'));
    await act(() => result.current.scan());
    expect(scanner).toHaveBeenCalledTimes(2);
    expect(result.current.state.phase).toBe('error');
    expect(result.current.state.error).toEqual(BOOM);
    expect(result.current.groups).toHaveLength(6);
  });

  it('drops a reply that arrives after unmount', async () => {
    const pending = deferred<ScanResult>();
    const scanner = vi.fn().mockReturnValue(pending.promise);
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { result, unmount } = renderHook(() => useScan({ scanner, now: () => T0 }));
    unmount();
    await act(async () => pending.resolve(RESULT));
    expect(result.current.state.phase).toBe('loading');
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
  });

  it('rescan waits for the scan in flight, then scans again and returns the fresh result', async () => {
    const first = deferred<ScanResult>();
    const scanner = vi.fn().mockReturnValueOnce(first.promise).mockResolvedValueOnce(EMPTY);
    const { result } = renderHook(() => useScan({ scanner, now: () => T0 }));
    expect(scanner).toHaveBeenCalledTimes(1);
    let fresh: ScanResult | null | undefined;
    const pending = act(async () => {
      fresh = await result.current.rescan();
    });
    first.resolve(RESULT);
    await pending;
    expect(scanner).toHaveBeenCalledTimes(2);
    expect(fresh).toEqual(EMPTY);
    expect(result.current.state.result).toEqual(EMPTY);
  });

  it('rescan resolves with null when its scan fails, keeping the earlier results', async () => {
    const scanner = vi.fn().mockResolvedValueOnce(RESULT).mockRejectedValueOnce(BOOM);
    const { result } = renderHook(() => useScan({ scanner, now: () => T1 }));
    await waitFor(() => expect(result.current.state.phase).toBe('success'));
    let fresh: ScanResult | null | undefined;
    await act(async () => {
      fresh = await result.current.rescan();
    });
    expect(fresh).toBeNull();
    expect(result.current.groups).toHaveLength(6);
  });
});
