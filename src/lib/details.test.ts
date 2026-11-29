import { describe, expect, it } from 'vitest';
import { bindingScope, formatStarted } from './details';

// Local-time dates, so the expectations hold in any time zone.
const at = (d: number, h: number, m: number, s: number) => new Date(2026, 10, d, h, m, s).getTime();
const iso = (ms: number) => new Date(ms).toISOString();

describe('bindingScope', () => {
  it('names wildcard, loopback and single-address bindings', () => {
    expect(bindingScope('0.0.0.0')).toBe('All interfaces');
    expect(bindingScope('::')).toBe('All interfaces');
    expect(bindingScope('127.0.0.1')).toBe('Loopback only');
    expect(bindingScope('127.0.0.53')).toBe('Loopback only');
    expect(bindingScope('::1')).toBe('Loopback only');
    expect(bindingScope('192.168.1.20')).toBe('This address only');
    expect(bindingScope('fe80::1')).toBe('This address only');
  });
});

describe('formatStarted', () => {
  const now = at(29, 11, 0, 0);

  it('says Today or Yesterday for recent starts, with a relative age', () => {
    expect(formatStarted(iso(at(29, 9, 14, 3)), now)).toEqual({
      when: 'Today 09:14:03',
      age: '1 h ago',
    });
    expect(formatStarted(iso(at(28, 23, 5, 0)), now)).toEqual({
      when: 'Yesterday 23:05:00',
      age: '11 h ago',
    });
  });

  it('uses the full local date for older starts', () => {
    expect(formatStarted(iso(at(3, 7, 58, 0)), now)).toEqual({
      when: '2026-11-03 07:58:00',
      age: '26 d ago',
    });
  });

  it('returns null for a value it cannot read, instead of guessing', () => {
    expect(formatStarted('not a time', now)).toBeNull();
  });
});
