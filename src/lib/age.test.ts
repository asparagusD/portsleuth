import { describe, expect, it } from 'vitest';
import { formatAge, isStale, STALE_AFTER_MS } from './age';

const S = 1000;
const MIN = 60 * S;

describe('formatAge', () => {
  it('says "just now" for the first few seconds, and for clock skew', () => {
    expect(formatAge(0)).toBe('just now');
    expect(formatAge(4 * S)).toBe('just now');
    expect(formatAge(-3 * S)).toBe('just now');
  });

  it('counts seconds, then minutes, hours and days', () => {
    expect(formatAge(5 * S)).toBe('5 s ago');
    expect(formatAge(59 * S)).toBe('59 s ago');
    expect(formatAge(60 * S)).toBe('1 min ago');
    expect(formatAge(59 * MIN + 59 * S)).toBe('59 min ago');
    expect(formatAge(60 * MIN)).toBe('1 h ago');
    expect(formatAge(23 * 60 * MIN)).toBe('23 h ago');
    expect(formatAge(48 * 60 * MIN)).toBe('2 d ago');
  });
});

describe('isStale', () => {
  it('turns stale at 5 minutes (Resolution 1)', () => {
    expect(STALE_AFTER_MS).toBe(5 * MIN);
    expect(isStale(5 * MIN - 1)).toBe(false);
    expect(isStale(5 * MIN)).toBe(true);
  });
});
