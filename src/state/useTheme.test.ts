import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { applyTheme, readThemeChoice, THEME_KEY, useTheme } from './useTheme';

/** A controllable prefers-color-scheme: light query (jsdom has no matchMedia). */
function stubSystem(light: boolean) {
  const listeners = new Set<() => void>();
  const query = {
    matches: light,
    addEventListener: (_: string, fn: () => void) => listeners.add(fn),
    removeEventListener: (_: string, fn: () => void) => listeners.delete(fn),
  };
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => query),
  );
  return {
    flip(next: boolean) {
      query.matches = next;
      listeners.forEach((fn) => fn());
    },
    listeners,
  };
}

const theme = () => document.documentElement.dataset.theme;

describe('useTheme (C8.3)', () => {
  beforeEach(() => {
    localStorage.clear();
    delete document.documentElement.dataset.theme;
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('defaults to System, which follows Windows, and keeps following it live', () => {
    const system = stubSystem(true);
    const { result } = renderHook(() => useTheme());
    expect(result.current[0]).toBe('system');
    expect(theme()).toBe('light');
    act(() => system.flip(false));
    expect(theme()).toBe('dark');
    act(() => system.flip(true));
    expect(theme()).toBe('light');
  });

  it('an explicit choice is applied, saved, and no longer follows Windows', () => {
    const system = stubSystem(true);
    const { result, unmount } = renderHook(() => useTheme());
    act(() => result.current[1]('dark'));
    expect(theme()).toBe('dark');
    expect(localStorage.getItem(THEME_KEY)).toBe('dark');
    expect(system.listeners.size).toBe(0);
    act(() => system.flip(false));
    expect(theme()).toBe('dark');
    unmount();
    // A later launch reads it back.
    expect(readThemeChoice()).toBe('dark');
    expect(renderHook(() => useTheme()).result.current[0]).toBe('dark');
  });

  it('an unreadable or unknown saved value falls back to System', () => {
    localStorage.setItem(THEME_KEY, 'sepia');
    expect(readThemeChoice()).toBe('system');
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(readThemeChoice()).toBe('system');
  });

  it('a choice that cannot be saved still applies for the session', () => {
    stubSystem(false);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    const { result } = renderHook(() => useTheme());
    act(() => result.current[1]('light'));
    expect(result.current[0]).toBe('light');
    expect(theme()).toBe('light');
  });

  it('applyTheme resolves System to dark when the query is unavailable', () => {
    expect(applyTheme('system')).toBe('dark');
    expect(theme()).toBe('dark');
  });
});
