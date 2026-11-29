import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MAX_TOASTS, SUCCESS_TOAST_MS, useToasts } from './useToasts';

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

const ok = (title: string) => ({ tone: 'ok' as const, title, body: 'Done.' });
const denied = (title: string) => ({ tone: 'denied' as const, title, body: 'Refused.' });

describe('useToasts', () => {
  it('shows the newest first and keeps at most three', () => {
    const { result } = renderHook(() => useToasts());
    act(() => {
      for (const t of ['a', 'b', 'c', 'd']) result.current.push(denied(t));
    });
    expect(MAX_TOASTS).toBe(3);
    expect(result.current.toasts.map((t) => t.title)).toEqual(['d', 'c', 'b']);
  });

  it('a success disappears after 5 s; a failure stays until dismissed', () => {
    const { result } = renderHook(() => useToasts());
    act(() => {
      result.current.push(denied('refused'));
      result.current.push(ok('done'));
    });
    act(() => vi.advanceTimersByTime(SUCCESS_TOAST_MS - 1));
    expect(result.current.toasts.map((t) => t.title)).toEqual(['done', 'refused']);
    act(() => vi.advanceTimersByTime(1));
    expect(result.current.toasts.map((t) => t.title)).toEqual(['refused']);
    act(() => vi.advanceTimersByTime(60_000));
    expect(result.current.toasts.map((t) => t.title)).toEqual(['refused']);
    act(() => result.current.dismiss(result.current.toasts[0].id));
    expect(result.current.toasts).toEqual([]);
  });

  it('stops its timers on unmount', () => {
    const { result, unmount } = renderHook(() => useToasts());
    act(() => result.current.push(ok('done')));
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
