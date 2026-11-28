import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AUTO_REFRESH_MS, useAutoRefresh, useDocumentVisible } from './useAutoRefresh';

type Props = Parameters<typeof useAutoRefresh>[0];

function setVisibility(state: 'visible' | 'hidden') {
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: state });
  document.dispatchEvent(new Event('visibilitychange'));
}

describe('useAutoRefresh', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    setVisibility('visible');
  });

  function setup(initial: Partial<Props> = {}) {
    const scan = vi.fn();
    const props: Props = { enabled: true, paused: false, isScanning: false, scan, ...initial };
    const view = renderHook((p: Props) => useAutoRefresh(p), { initialProps: props });
    return { scan, props, ...view };
  }

  it('is 5 s', () => {
    expect(AUTO_REFRESH_MS).toBe(5000);
  });

  it('fires 5 s after it is switched on, and again 5 s after each scan ends', () => {
    const { scan, props, rerender } = setup();
    act(() => vi.advanceTimersByTime(4999));
    expect(scan).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(scan).toHaveBeenCalledTimes(1);
    // The scan runs, then finishes: the next one is 5 s after it ends.
    rerender({ ...props, isScanning: true });
    rerender({ ...props, isScanning: false });
    act(() => vi.advanceTimersByTime(5000));
    expect(scan).toHaveBeenCalledTimes(2);
  });

  it('never fires while off', () => {
    const { scan } = setup({ enabled: false });
    act(() => vi.advanceTimersByTime(60_000));
    expect(scan).not.toHaveBeenCalled();
  });

  it('does not overlap: no timer runs while a scan is in flight, however long it takes', () => {
    const { scan, props, rerender } = setup();
    act(() => vi.advanceTimersByTime(2000));
    rerender({ ...props, isScanning: true }); // e.g. a manual refresh started
    act(() => vi.advanceTimersByTime(30_000));
    expect(scan).not.toHaveBeenCalled();
    rerender({ ...props, isScanning: false });
    act(() => vi.advanceTimersByTime(4999));
    expect(scan).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(scan).toHaveBeenCalledTimes(1);
  });

  it('pauses while paused (dialog open or window hidden) and restarts the 5 s after', () => {
    const { scan, props, rerender } = setup();
    act(() => vi.advanceTimersByTime(4000));
    rerender({ ...props, paused: true });
    act(() => vi.advanceTimersByTime(60_000));
    expect(scan).not.toHaveBeenCalled();
    rerender({ ...props, paused: false });
    act(() => vi.advanceTimersByTime(4999));
    expect(scan).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(scan).toHaveBeenCalledTimes(1);
  });

  it('stops when switched off and on unmount', () => {
    const { scan, props, rerender, unmount } = setup();
    rerender({ ...props, enabled: false });
    act(() => vi.advanceTimersByTime(10_000));
    rerender({ ...props, enabled: true });
    unmount();
    act(() => vi.advanceTimersByTime(10_000));
    expect(scan).not.toHaveBeenCalled();
  });
});

describe('useAutoRefresh: skip while minimised', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('asks before each automatic scan and skips it while the answer is yes', async () => {
    const scan = vi.fn();
    const skip = vi
      .fn()
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce(true)
      .mockResolvedValue(false);
    renderHook(() =>
      useAutoRefresh({ enabled: true, paused: false, isScanning: false, scan, skip }),
    );
    await act(() => vi.advanceTimersByTimeAsync(5000));
    expect(skip).toHaveBeenCalledTimes(1);
    expect(scan).not.toHaveBeenCalled();
    await act(() => vi.advanceTimersByTimeAsync(5000)); // still minimised: asks again 5 s later
    expect(skip).toHaveBeenCalledTimes(2);
    expect(scan).not.toHaveBeenCalled();
    await act(() => vi.advanceTimersByTimeAsync(5000)); // restored
    expect(skip).toHaveBeenCalledTimes(3);
    expect(scan).toHaveBeenCalledTimes(1);
  });

  it('scans when the check itself fails (never stuck, never guessing "minimised")', async () => {
    const scan = vi.fn();
    const skip = vi.fn().mockRejectedValue({ kind: 'ipc', message: 'denied' });
    renderHook(() =>
      useAutoRefresh({ enabled: true, paused: false, isScanning: false, scan, skip }),
    );
    await act(() => vi.advanceTimersByTimeAsync(5000));
    expect(scan).toHaveBeenCalledTimes(1);
  });

  it('does not scan if switched off while the check is pending', async () => {
    const scan = vi.fn();
    let answer!: (v: boolean) => void;
    const skip = vi.fn(() => new Promise<boolean>((r) => (answer = r)));
    const { rerender } = renderHook((p: Props) => useAutoRefresh(p), {
      initialProps: { enabled: true, paused: false, isScanning: false, scan, skip },
    });
    await act(() => vi.advanceTimersByTimeAsync(5000));
    rerender({ enabled: false, paused: false, isScanning: false, scan, skip });
    await act(async () => answer(false));
    expect(scan).not.toHaveBeenCalled();
  });
});

describe('useDocumentVisible', () => {
  afterEach(() => setVisibility('visible'));

  it('follows document.visibilityState', () => {
    const { result } = renderHook(() => useDocumentVisible());
    expect(result.current).toBe(true);
    act(() => setVisibility('hidden'));
    expect(result.current).toBe(false);
    act(() => setVisibility('visible'));
    expect(result.current).toBe(true);
  });

  it('combined with the hook: pauses when hidden', () => {
    vi.useFakeTimers();
    const scan = vi.fn();
    renderHook(() => {
      const visible = useDocumentVisible();
      useAutoRefresh({ enabled: true, paused: !visible, isScanning: false, scan });
    });
    act(() => setVisibility('hidden'));
    act(() => vi.advanceTimersByTime(20_000));
    expect(scan).not.toHaveBeenCalled();
    act(() => setVisibility('visible'));
    act(() => vi.advanceTimersByTime(5000));
    expect(scan).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });
});
