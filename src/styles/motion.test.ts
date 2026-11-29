// Reduced motion (C7.2): the global rule in index.css removes every animation and transition,
// and no animated cue is the only sign of a state. Each pulse has a non-motion twin: the busy
// Refresh icon is accent-coloured with aria-busy, the scanning dot sits beside "Scanning…", the
// terminating dot beside its label, and skeleton bars stay visible without the pulse.
import { describe, expect, it } from 'vitest';
import CSS from './index.css?raw';
import TOKENS from './tokens.css?raw';

describe('prefers-reduced-motion', () => {
  it('turns off every animation and transition, pseudo-elements included', () => {
    const block = /@media \(prefers-reduced-motion: reduce\)\s*\{([\s\S]*?)\n {2}\}/.exec(CSS);
    expect(block).not.toBeNull();
    const rules = block![1]!;
    expect(rules).toMatch(/\*,\s*\*::before,\s*\*::after\s*\{/);
    expect(rules).toContain('animation: none !important');
    expect(rules).toContain('transition: none !important');
  });

  it('keeps every animation short, except the busy pulse that has a text twin', () => {
    const durations = [...(CSS + TOKENS).matchAll(/--animate-([\w-]+):\s*[\w-]+\s+([\d.]+)(m?s)/g)];
    expect(durations.length).toBeGreaterThan(0);
    for (const [, name, value, unit] of durations) {
      const ms = Number(value) * (unit === 's' ? 1000 : 1);
      if (name === 'pulse') expect(ms).toBeLessThanOrEqual(1500);
      else expect(ms).toBeLessThanOrEqual(250);
    }
  });
});
