# PortSleuth design brief

PortSleuth is a focused Windows developer utility that should feel like a
well-made OS tool, closer to Windows Terminal, Linear or Raycast than to a
SaaS analytics dashboard. Dark theme by default; light theme optional.
Information-dense but calm. Monospaced type for ports, PIDs, addresses
and paths; a clean sans for interface text; tabular numerals wherever
numbers align. Neutral, slightly tinted surfaces, one restrained accent
colour, semantic colours used only for status (listening, partial,
denied, error, danger). No gradients, glassmorphism, decorative cards,
marketing hero sections or charts. Subtle motion only (150–200 ms state
changes) with full respect for reduced-motion settings. The danger action
(Terminate) must be clearly distinct and never the visually dominant
element. Keyboard-first: Ctrl+F search, F5 refresh, arrow-key row
navigation, Enter opens details, Esc closes panels and dialogs. Fonts are
bundled locally (offline app, strict CSP). Minimum window 960x600.

## Handoff

A Claude Design handoff exists: [`design/HANDOFF_SUMMARY.md`](../../design/HANDOFF_SUMMARY.md),
with the source files in `design/handoff/project/` (`portsleuth.css` holds every value). Its
tokens and components take precedence over this brief and over defaults from the Impeccable and
taste skills. Its Resolutions section (CD1.3) wins over the rest of the handoff. Where the
handoff says nothing, the gap is marked in [`SHAPE.md`](SHAPE.md) rather than invented.
