# Design

PortSleuth's visual system. **Order of authority:** `design/HANDOFF_SUMMARY.md` (Resolutions
first) and `design/handoff/project/portsleuth.css` → [`BRIEF.md`](BRIEF.md) → this file →
defaults from the Impeccable and taste skills. Product truth lives in
[`PRODUCT.md`](PRODUCT.md); the main-window plan is in [`SHAPE.md`](SHAPE.md).

Status (C3.2): token values live in code, not here. `src/styles/tokens.css` holds the
handoff's colours converted to OKLCH (original hex in comments), and `src/styles/index.css`
maps them to Tailwind utilities and shadcn's variable names. C3.4 refreshes this file from
the built system.

## Mode and world

- **Impeccable mode: Operate.** The user completes a task; scanability, consistency and
  native expectations outrank expression. Brand lives in precise details: the app mark,
  the mono data type, one blue accent.
- **World: established by the handoff.** Dark and light themes from the same tokens; a System / Dark / Light control in the top
  bar, System at first launch (C8.3, user decision). Neutral cool-grey surfaces separated by 1 px borders, flat except toast and dialog.
  Inter for interface text, JetBrains Mono for data, `tabular-nums` everywhere.

## Taste-skill dials

| Dial | Value | Meaning here |
|---|---|---|
| `VISUAL_DENSITY` | **8** (high) | Cockpit mode: 36 px rows, tight paddings, 1 px lines instead of boxes, mono for every number. |
| `MOTION_INTENSITY` | **2** (low) | Static: hover, focus and state changes only (150–200 ms). No load-in, stagger, spring or perpetual animation; the only loop is the skeleton and busy-dot pulse while loading. Reduced motion turns all of it off. |
| `DESIGN_VARIANCE` | **2** (low) | Predictable: a fixed column layout (top bar, summary strip, table, optional details panel, status bar), left-aligned, symmetric paddings. |

**Applied from the taste skill:** its anti-generic rules for
- type: no oversized headings; hierarchy from weight and colour; no serif;
- colour: one accent, no purple or neon, no pure black, one neutral family, status colours
  only for status;
- spacing: an exact 4 px scale and grids over flex maths;
- materials: no cards unless elevation means something, no glows or gradient text;
- states: skeletons rather than spinners, composed empty and error states;
- copy: concrete verbs, no filler words, no fake numbers, no emoji.

**Ignored from the taste skill:** all landing-page and marketing guidance (hero sections,
bento grids, the "motion engine" and perpetual micro-interactions, magnetic buttons,
glassmorphism, scroll animation, the creative arsenal), the RSC and Next.js defaults, the
`max-w-7xl` page container and mobile breakpoints (a desktop window, minimum 960 × 600), and
`:active` push transforms.

**Overrides where the skill conflicts with this project:**

- **Fonts:** Inter + JetBrains Mono, as fixed by the handoff and decision CD1.3, despite the
  skill's Inter ban. Bundled locally via `@fontsource-variable`; never remote.
- **Icons:** `lucide-react` (SPEC §4, CD1.3), not Phosphor or Radix icons. 14 px, stroke
  1.5 with `absoluteStrokeWidth`.
- **Placeholders:** no picsum, Unsplash or any remote asset (constraint 6). Sample data comes
  from the IPC fixtures, not from invented names or numbers.
- **shadcn/ui:** only the primitives in use, restyled onto the handoff tokens (radii, colours,
  shadows); never in its default theme.
- **No Framer Motion or GSAP:** CSS transitions on `opacity` and `transform` only.

## Fonts and licences

| Family | Package (pinned) | Files bundled | Licence |
|---|---|---|---|
| Inter (variable, wght 100–900) | `@fontsource-variable/inter` 5.3.0 | `inter-latin-wght-normal.woff2`, 48 KB | SIL Open Font License 1.1 |
| JetBrains Mono (variable, wght 100–800) | `@fontsource-variable/jetbrains-mono` 5.3.0 | `jetbrains-mono-latin-wght-normal.woff2`, 40 KB | SIL Open Font License 1.1 |

Declared in `src/styles/fonts.css`, Latin subset only, emitted as files beside the CSS
(`font-src 'self'`). Fallbacks: Segoe UI and Cascadia Mono. The OFL texts are in each
package's `LICENSE`; they go into the installer's third-party notices in C9. Icons:
`lucide-react` 1.73.0 (ISC).

## Primitives

`src/components/ui/`, shadcn/ui sources (registry, shadcn 4.23.0) restyled to the handoff:

- **Theming by variable mapping:** components use only theme names (`bg-primary`,
  `border-input`, `text-muted-foreground`, `bg-accent` for hover, `text-destructive`) that
  `src/styles/index.css` maps to the handoff tokens. No colour literals in components.
  Component edits were limited to the handoff's sizes (28 px controls, 30 px search, 36 px
  rows), its variant set (default, primary, ghost, danger, plus the `isDefault` ring), and
  dropping `outline-none` so the base focus ring always shows.
- **From shadcn:** button, input, table, tooltip (Radix), switch (Radix), badge (platform
  plus status variants). Added: `kbd` and `icon.ts` (shared Lucide settings).
- **Not from shadcn (C3.2 decision, CSP):** Radix Dialog's scroll lock and sonner both inject
  `<style>` tags that `style-src 'self'` blocks. `dialog.tsx` uses the native `<dialog>`
  (`showModal`, Esc routed to `onClose`, focus to the child marked `data-autofocus`), and
  `toast.tsx` is a presentational toast; the toast queue, timing and live region are C6.
- **Contrast (closed in C7.2a):** the light `ok`, `warn`, `denied` and `error` tags were 3.94 to
  4.46:1 on their tints; their tokens were darkened slightly and every pair in both themes now
  passes, enforced by `src/styles/contrast.test.ts`.

## Rules every screen follows

1. **Data type:** ports, PIDs, addresses, paths and counts use JetBrains Mono with tabular
   numerals; labels and prose use Inter. Every small label (stat labels, column heads,
   status bar) uses the handoff's label role, 11.5/16 at weight 500 in tertiary text. The
   handoff's `.ps-stat__label` (11 px, 400) contradicts its own role table; the role table
   wins (critique round 1, C3.4b). Numeric columns (Port, PID) are right-aligned so digits line
   up by place value; words that are not counts (the refresh age) use Inter, never mono
   (C8.2). Long values in the details panel wrap after their separators (`.`, `:`, `\`).
2. **Colour:** the accent marks focus, selection and the primary action only. `ok`, `warn`,
   `denied`, `error` and `danger` appear only on status (tags, status bar, banners, callouts)
   and on Terminate. Partial metadata is quiet text plus a small tag, not a warning wash.
3. **Terminate:** danger styling, but it is never the largest or most saturated element on
   screen, and never the default button. In the dialog, Cancel holds focus and the default
   ring.
4. **Elevation:** bars, table and panel are flat with 1 px borders; only the toast and the
   dialog cast shadows.
5. **Focus:** 2 px accent outline, 2 px offset (inset on table rows), visible in both themes;
   danger controls use the danger colour.
6. **Motion:** 150 ms for hover, focus and toggles; 200 ms for dialog and toast entry (fade
   plus 6 px rise); `cubic-bezier(.2,0,0,1)`; nothing when `prefers-reduced-motion` is set.
7. **Missing data:** "Unavailable · <reason>" in tertiary text; "None" in secondary text when
   read and empty. Never a dash in a field that was read; "—" only for stats that have no
   scan yet.
8. **Contrast:** WCAG 2.2 AA in both themes (text 4.5:1, control boundaries 3:1).
