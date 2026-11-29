// WCAG AA contrast for every colour pair the UI draws, read from tokens.css itself, in both
// themes (C7.2, decision D3). Text needs 4.5:1; focus rings, control borders, icons and status
// dots need 3:1 (SC 1.4.11). Tints (`bg-ok/14`) are composited over the surface they sit on.
import { describe, expect, it } from 'vitest';
// The stylesheet text itself, so the test checks the tokens that ship.
import CSS from './tokens.css?raw';

type Rgb = [number, number, number];
type Rgba = [number, number, number, number];

/** The custom properties of the first block whose selector matches. */
function block(selector: RegExp): Record<string, string> {
  const match = selector.exec(CSS);
  if (!match) throw new Error(`no block ${selector}`);
  const body = CSS.slice(match.index, CSS.indexOf('}', match.index));
  const tokens: Record<string, string> = {};
  for (const [, name, value] of body.matchAll(/--([\w-]+):\s*([^;]+);/g)) {
    tokens[name!] = value!.trim();
  }
  return tokens;
}

const THEMES = {
  dark: block(/:root\s*\{/),
  light: { ...block(/:root\s*\{/), ...block(/\[data-theme='light'\]\s*\{/) },
};

/** OKLCH (CSS Color 4) to sRGB 0..1, with alpha. */
function oklch(value: string): Rgba {
  const m = /oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*(?:\/\s*([\d.]+))?\s*\)/.exec(value);
  if (!m) throw new Error(`not oklch: ${value}`);
  const [l, c, h] = [Number(m[1]), Number(m[2]), (Number(m[3]) * Math.PI) / 180];
  const a = c * Math.cos(h);
  const b = c * Math.sin(h);
  const l_ = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m_ = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s_ = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const linear = [
    4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_,
    -1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_,
    -0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_,
  ];
  const gamma = (x: number) => {
    const v = Math.min(1, Math.max(0, x));
    return v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055;
  };
  return [gamma(linear[0]!), gamma(linear[1]!), gamma(linear[2]!), m[4] ? Number(m[4]) : 1];
}

function over([r, g, b, a]: Rgba, base: Rgb): Rgb {
  return [r * a + base[0] * (1 - a), g * a + base[1] * (1 - a), b * a + base[2] * (1 - a)];
}

function luminance(rgb: Rgb): number {
  const lin = rgb.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * lin[0]! + 0.7152 * lin[1]! + 0.0722 * lin[2]!;
}

function ratio(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

/** A surface: a token, or a token tinted at `alpha` over another surface. */
type Ground = string | { tint: string; alpha: number; on: string };

function resolve(theme: Record<string, string>, ground: Ground): Rgb {
  if (typeof ground === 'string') {
    const [r, g, b, a] = oklch(theme[ground]!);
    if (a !== 1) throw new Error(`${ground} is translucent; give it a ground`);
    return [r, g, b];
  }
  const [r, g, b, a] = oklch(theme[ground.tint]!);
  return over([r, g, b, a * ground.alpha], resolve(theme, ground.on));
}

function label(ground: Ground): string {
  return typeof ground === 'string'
    ? ground
    : `${ground.tint}/${Math.round(ground.alpha * 100)}%·${ground.on}`;
}

const SURFACES = ['bg', 'surface', 'raised', 'inset', 'hover', 'selected'];
const tint = (name: string, alpha: number, on: string): Ground => ({ tint: name, alpha, on });

// [foreground token, ground, minimum, where it appears]
const PAIRS: [string, Ground, number, string][] = [
  // Body, secondary and tertiary text on every surface (tables, panel, dialog, toasts, inputs).
  ...['text', 'text-2', 'text-3'].flatMap((fg) =>
    SURFACES.map((bg): [string, Ground, number, string] => [fg, bg, 4.5, 'text']),
  ),
  // Status tags: the colour on its own 14% tint, in rows, the panel and a selected row.
  ...['ok', 'warn', 'denied', 'error'].flatMap((s) =>
    ['bg', 'surface', 'selected'].map((on): [string, Ground, number, string] => [
      s,
      tint(s, 0.14, on),
      4.5,
      'badge',
    ]),
  ),
  ['error', 'surface', 4.5, 'status bar failure text'],
  ['text', tint('error', 0.09, 'bg'), 4.5, 'scan-failed banner'],
  ['text', tint('warn', 0.09, 'raised'), 4.5, 'terminate warning'],
  ['accent', tint('accent-soft', 1, 'bg'), 4.5, 'pressed quick filter'],
  ['accent-fg', 'accent', 4.5, 'primary button'],
  ['danger', 'surface', 4.5, 'Terminate… in the panel'],
  ['danger', 'raised', 4.5, 'Terminate in the dialog'],
  ['danger', tint('danger', 0.14, 'raised'), 4.5, 'danger button hover'],
  // Non-text: control borders, focus rings, icons and status dots (3:1).
  ...['bg', 'surface', 'raised'].map((bg): [string, Ground, number, string] => [
    'border-control',
    bg,
    3,
    'control border',
  ]),
  ...SURFACES.map((bg): [string, Ground, number, string] => ['accent', bg, 3, 'focus ring']),
  ['danger', 'surface', 3, 'danger focus ring'],
  ['danger', 'raised', 3, 'danger focus ring'],
  ['accent', 'selected', 3, 'selected row chevron'],
  ['ok', 'surface', 3, 'status dot'],
  ['error', 'surface', 3, 'status dot'],
  ['warn', 'raised', 3, 'warning icon'],
];

describe.each(Object.entries(THEMES))('%s theme contrast (WCAG AA)', (_, theme) => {
  it.each(PAIRS.map(([fg, bg, min, where]) => ({ fg, bg, min, where, name: label(bg) })))(
    '$fg on $name ≥ $min:1 ($where)',
    ({ fg, bg, min }) => {
      const value = ratio(resolve(theme, fg), resolve(theme, bg));
      expect(Number(value.toFixed(2))).toBeGreaterThanOrEqual(min);
    },
  );
});

describe('the contrast helper', () => {
  it('matches known WCAG ratios', () => {
    expect(ratio([0, 0, 0], [1, 1, 1])).toBeCloseTo(21, 5);
    // #767676 on white is the classic 4.54:1.
    const gray = 0x76 / 255;
    expect(ratio([gray, gray, gray], [1, 1, 1])).toBeCloseTo(4.54, 2);
    // White in OKLCH converts to sRGB white.
    expect(oklch('oklch(1 0 0)').slice(0, 3)).toEqual([1, 1, 1].map((v) => expect.closeTo(v, 4)));
  });
});
