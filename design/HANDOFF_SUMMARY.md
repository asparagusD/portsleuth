# Claude Design handoff: summary

Source: a Claude Design canvas titled "PortSleuth" (24 artboards), received in CD1.2. The
bundle is saved under `design/handoff/project/` (`canvas.json` index, one `.dc.html` per
artboard, `portsleuth.css`). This file summarises it for C3 to C8.

Versions: CD1.2 saved the handoff as received. In CD1.4 the canvas was updated to apply the
[Resolutions](#resolutions-cd13) and `design/handoff/project/` now mirrors that update
(`Main.dc.html`, `Components.dc.html`, `Tokens.dc.html`, `portsleuth.css`; git history keeps
the original). The sections from Screens to Gaps describe the original handoff; where they
differ from Resolutions, Resolutions and the current files win. Where the
handoff says nothing, this file says **not specified**. Where it disagrees with
`docs/SPEC.md`, CLAUDE.md or the decisions in `docs/PROGRESS.md`, the spec and decisions win;
those conflicts are listed under Gaps and questions.

The artboards load `./support.js` (the Claude Design runtime), which is not part of the
bundle, so they do not render outside the canvas. `portsleuth.css` is plain CSS and is the
reference for every value below.

## Screens

No rendered images were in the bundle, so `design/screens/` is not created. The screens are:

| Artboard | Theme | Size | Scene |
|---|---|---|---|
| `Main.dc.html` (interactive prototype; props `theme`, `size`, `scene`) | dark | 1200 × 760 | default |
| `Main-Light-1200`, `Main-Dark-960`, `Main-Light-960` | light / dark / light | 1200, 960 | default |
| `Details-{Dark,Light}-{1200,960}` | both | both | details |
| `Confirm-{Dark,Light}-{1200,960}` | both | both | confirm |
| `State-Loading` | dark | 1200 | loading |
| `State-Empty` | dark | 1200 | empty |
| `State-No-Matches` | dark | 1200 | no-matches (query "nginx") |
| `State-Partial` | dark | 1200 | partial (PID 812 selected) |
| `State-Scan-Failed-Kept` | dark | 1200 | scan-failed-kept |
| `State-Scan-Failed-Empty` | dark | 1200 | scan-failed-empty |
| `Toast-Success`, `Toast-Denied`, `Toast-Exited`, `Toast-Identity-Changed` | dark | 1200 | toasts |
| `Tokens.dc.html` | both | 1600 × 1200 | token specimen |
| `Components.dc.html` | both | 1600 × 1480 | component specimen |

CD1.4 adds two `scene` values to `Main.dc.html` with no artboard of their own: `stale`
(refresh age in warn colour) and `caution` (Terminate dialog for `svchost.exe` with the
service-process warning).

Every scene artboard is `Main` with different props. The nine required UI states in SPEC §6
are all covered. State and toast screens exist in dark at 1200 only; light and 960 versions
of them are not specified.

## Tokens

All tokens are CSS custom properties scoped to `.ps`; colours switch on `data-theme`.

**Colour** (dark is the default):

| Token | Dark | Light | Use |
|---|---|---|---|
| `--bg` | `#0F1114` | `#F5F6F8` | Window, table ground |
| `--surface` | `#15181C` | `#FFFFFF` | Bars, details panel |
| `--raised` | `#1B1F24` | `#FFFFFF` | Buttons, dialog, toast |
| `--inset` | `#0B0D0F` | `#EDEFF2` | Inputs, chips, path box |
| `--hover` | `#1A1D22` | `#ECEEF2` | Row and control hover |
| `--selected` | `#17263A` | `#E1ECFD` | Selected row |
| `--border` | `#262B32` | `#DDE1E7` | Dividers |
| `--border-strong` | `#3A414B` | `#B9C0CA` | Overlays, kbd, badge |
| `--border-control` | `#6B7480` | `#7F8792` | Inputs, buttons (3:1) |
| `--text` | `#E7E9EC` | `#14171B` | Primary text |
| `--text-2` | `#A7AEB8` | `#47505B` | Secondary text |
| `--text-3` | `#8A929D` | `#5C6570` | Labels, hints (4.5:1) |
| `--accent` | `#6CA8FF` | `#1D5FD0` | Focus, selection, primary |
| `--accent-fg` | `#0A1422` | `#FFFFFF` | Text on accent |
| `--accent-soft` | `rgba(108,168,255,.14)` | `rgba(29,95,208,.10)` | Active filter, focus halo |
| `--ok` | `#4FC48D` | `#17764A` | Listening |
| `--warn` | `#E3B352` | `#875800` | Partial metadata |
| `--denied` | `#F0935F` | `#A6440F` | Permission denied |
| `--error` | `#F5787A` | `#BE242C` | Scan error |
| `--danger` | `#F5787A` | `#BE242C` | Terminate |
| `--scrim` | `rgba(4,6,8,.6)` | `rgba(20,23,27,.35)` | Behind dialog |
| `--shadow-1` | `0 4px 12px rgba(0,0,0,.4)` | `0 4px 12px rgba(20,23,27,.12)` | Toast |
| `--shadow-2` | `0 16px 40px rgba(0,0,0,.55)` | `0 16px 40px rgba(20,23,27,.2)` | Dialog |

Tinted surfaces use `color-mix(in srgb, <status> N%, transparent)`: tags 14%, banner 9%
background / 45% border, callout 9% / 40%, danger hover 14%.

**Shared:**

- Type scale: `--text-xs` 11, `-sm` 12, `-md` 13, `-lg` 14, `-xl` 16, `-2xl` 20 (px). Base
  13/20, `tabular-nums` everywhere.
- Interface roles (Inter): 16/24·600 dialog title; 14/20·600 process name, empty-state title;
  13/20·400 body and table; 12/18 secondary, buttons at 500; 11.5/16·500 labels, column
  heads, status bar; 11/16·500 badges and tags.
- Data roles (JetBrains Mono): 20/28·500 details port; 16/22·500 summary values; 13/20·500
  table port; 12/18 PID; 11.5/18 addresses and paths.
- Spacing: `--space-1` 4, `-2` 8, `-3` 12, `-4` 16, `-5` 20, `-6` 24, `-8` 32.
- Radius: `sm` 4 (chips, tags, kbd), `md` 6 (buttons, inputs, banner), `lg` 8 (toast), `xl` 12
  (dialog).
- Fixed sizes: `--row-h` 36, `--control-h` 28 (search field 30), top bar 44, status bar 28,
  table head 30, details panel 360 at 1200 / 312 at 960, dialog 440, toast 340.
- Elevation: bars, table and panel are flat with 1 px borders; only toast (`--shadow-1`) and
  dialog (`--shadow-2` over `--scrim`) cast shadows.
- Motion: `--motion-fast` 150 ms (hover, focus, switch, filter); `--motion-base` 200 ms
  (dialog and toast enter: fade plus 6 px rise); `--ease` `cubic-bezier(.2,0,0,1)`; skeleton
  and busy dot pulse 1.2 s; `prefers-reduced-motion` turns all animation and transitions off.
- Focus: 2 px `--accent` outline, 2 px offset; inset (−2 px) on table rows; danger buttons
  use `--danger`; the search input uses an accent border plus a 3 px `--accent-soft` halo.

## Fonts

| Family | Weights used | Licence (as stated in the handoff) | Fallbacks |
|---|---|---|---|
| Inter | 400, 500, 600 | SIL Open Font License 1.1 | Segoe UI, system-ui, sans-serif |
| JetBrains Mono | 400, 500 | SIL Open Font License 1.1 | Cascadia Mono, Consolas, monospace |

The artboards load both from Google Fonts. The app must bundle them locally (constraint 6;
decision "Fonts: bundled locally"). Font file versions and source are not specified.

## Components

Hover and focus states in `Components.dc.html` are pinned with `.is-hover` / `.is-focus`
helpers; the app uses the real pseudo-classes.

| Component | Variants | States |
|---|---|---|
| Button `.ps-btn` | neutral, `--primary`, `--ghost`, `--danger`; `.is-default` (accent ring, dialog Cancel) | default, hover, focus, disabled (45% opacity) |
| Icon button `.ps-iconbtn` | 28 × 28, transparent | default, hover |
| Switch `.ps-switch` | label plus optional mono meta ("5 s") | on, off, focus |
| Badge `.ps-badge` | platform ("Windows") | none |
| Keycap `.ps-kbd` | F5, Ctrl F, Esc | none |
| Address chip `.ps-chip` | mono, inset ground | none |
| Status tag `.ps-tag` | ok (with dot), warn, denied, error | none |
| Search `.ps-search` | icon left, keycap right (Ctrl F, Esc when filled) | empty, focused, filled |
| Quick filter `.ps-filter` | label plus mono count | pressed, unpressed, hover, focus |
| Table row `.ps-row` | data row, skeleton row | default, hover, selected, focus, partial ("Unknown process" plus Partial tag), loading |
| Banner `.ps-banner` | error, with Retry | none |
| Toast `.ps-toast` | ok, denied, info, warn | enter animation; dismiss button |
| Status segment `.ps-status` | ok, busy (pulsing dot), warn (icon), error | none |
| Empty state `.ps-empty` | neutral icon, error icon | none |
| Details panel `.ps-details` | 360 / 312 wide | metadata complete / partial; Copy / Copied; Terminate enabled / disabled |
| Dialog `.ps-dialog` | alertdialog over scrim | none |

Icons are inline 16 × 16 stroke SVGs (1.5 stroke, round caps): search, refresh, chevron,
close, warning triangle, copy, plus an 18 × 18 app mark (magnifier with two accent dots).

## Screen notes

**Main window** (column): top bar 44 → body (main column plus optional details panel) →
status bar 28.

- Top bar: mark, "PortSleuth", "Windows" badge, spacer, Auto-refresh switch ("5 s"),
  Refresh button with F5 keycap.
- Summary strip: Listening sockets, Unique ports, Processes, Last refreshed; mono values,
  dividers between; "—" while blank.
- Toolbar: search (320 px basis, 180 min; placeholder "Search port, process, PID or path"),
  quick filters All / Common dev ports / Unknown process with counts, count label
  ("15 ports" or "N of 15 ports") pushed right.
- Table: columns Port 76, Address minmax(170,1.2fr), Process minmax(180,1.4fr), PID 72
  (right-aligned), User minmax(140,1fr), chevron 28; 16 px gap. One row per (port, PID) with
  one chip per address, which matches the binding group concept. Rows are buttons.
- At ≤ 700 px main width (container query, so the 960 window with the panel open), the User
  column and count label hide and columns tighten (64 / 140 / 150 / 60 / 20).
- Status bar: scan status (e.g. "Scan complete · 22 sockets · 41 ms"), permission warning
  ("Not elevated · 2 processes have partial metadata"), spacer, "Windows 11 · x64".

**Details panel**: header with `:port`, Listening tag, "TCP", close button. Sections:
Bindings (chip plus "Loopback only" / "All interfaces"), Process (name plus a one-line
description), key–value list (PID, User, Parent PID as "pid · name", Started, Metadata tag),
Executable path box with Copy, Limitations list. Footer: danger "Terminate…" plus hint.
Terminate is disabled for system processes and for processes with unknown identity.

**Terminate dialog**: title "Terminate {name}?", key–value list (Process, PID, Path, Ports
held), warn callout ("Unsaved data in this process will be lost…"), actions with danger
"Terminate {name}" on the left and default-ringed "Cancel Esc" on the right.

**States**: loading shows 10 skeleton rows and "—" stats; empty and no-match use centred
empty states with Refresh / "Clear search and filters"; scan failure with old results keeps
the table and shows the error banner plus an error status; scan failure with no results
shows an error empty state with primary Retry.

**Toasts** (bottom right, 16 px in, above the status bar): terminated, permission denied,
already exited, terminate cancelled because identity changed.

**Keyboard** (prototype): F5 refresh, Ctrl F focus search, Esc closes dialog → clears
search and filters → closes panel, Up/Down move the selection.

## Mapping to chunks

| Chunk | Takes from the handoff |
|---|---|
| C3 tokens + shell | Colour, type, spacing, radius, elevation, motion and focus tokens; bundled fonts; top bar, summary strip, status bar, app mark; button, switch, badge, kbd primitives |
| C4 table and states | Toolbar (search, quick filters, count), table head and rows, chips, tags, skeleton, empty / no-match / scan-failed states, banner, 700 px container rule |
| C5 details | Details panel, bindings list, key–value list, path box with Copy, limitations, metadata tags, disabled-Terminate hints |
| C6 dialog and toasts | Terminate dialog, scrim, callout, four toast variants and their copy |
| C8 polish | Motion and reduced motion, 960 layout check, light theme (C8.3), screenshots against the artboards |

## Gaps and questions

Conflicts with the spec or recorded decisions. All seven are resolved in CD1.3; see
[Resolutions](#resolutions-cd13) for what to build instead.

1. **Auto-refresh default.** The design shows it on; the decision is off by default, 5 s when on.
2. **"Not available" vs "Unavailable".** The design writes "Not available"; SPEC §5.4 and
   constraint 5 say "Unavailable".
3. **Icons.** Hand-drawn inline SVGs; the spec says Lucide.
4. **Remote fonts.** Google Fonts links in the artboards; fonts must be bundled.
5. **Process descriptions.** Hand-written prose per process ("Node.js runtime. Port 5173 is
   the Vite dev server default.") with no data source (constraint 5).
6. **Which processes are "system".** Terminate is disabled for `svchost.exe` too; the
   protected list in CLAUDE.md is narrower.
7. **Search scope.** The design also searches user and executable path; SPEC §5.3 lists port,
   name, PID and address.

Not specified:

- Theme switching (system / manual control) and where a theme control would live.
- Light and 960 versions of the state and toast screens.
- Toast auto-dismiss timing and stacking.
- Window minimum size beyond the 960 × 600 frames; behaviour below 960.
- Sorting and column resizing.
- How several addresses with different PIDs on one port are shown.
- Linux platform badge and status-bar text.
- What "Started" shows for older processes (mock uses "At boot · hh:mm:ss" / "Today · hh:mm:ss").
- Copy for termination failures other than permission denied, already exited and identity
  changed (e.g. a protected process reached through a stale row).
- Font file versions (resolution 4 names the packages; versions are fixed when installed).

## Resolutions (CD1.3)

Each resolution keeps the design's look and fixes only what breaks the spec or a constraint.
The canvas and `design/handoff/project/` apply these since CD1.4; if they ever disagree,
this section wins. Package and icon names below are to be confirmed against the installed versions
when the chunk that uses them starts (constraint 7).

### 1. Auto-refresh: off, but staleness is visible

- The switch starts **off** at every launch (decision kept). Label "Auto-refresh", meta
  shows "5 s" only while on. Not persisted, so a fresh launch never polls on its own.
- While off, the Last refreshed stat gains a relative age under it in `--text-3`
  ("2 min ago", updated each minute from a local clock, no rescans). After 5 minutes the
  age turns `--warn`, which nudges a refresh without automating one.
- While on: refresh **pauses** while the terminate dialog is open and while the window is
  hidden or minimised; the status bar says "Auto-refresh paused" in those cases. The
  details panel does not pause it.
- If the selected binding group disappears on a refresh, the panel stays open with its last
  data, greyed, and a banner "This port is no longer listening." Terminate is disabled.
  This closes the C4.4 open item.

### 2. "Unavailable", with the reason beside it

- Any field PortSleuth tried to read and could not shows **"Unavailable"** in `--text-3`,
  followed by the reason from the metadata status: "Unavailable · access denied"
  (`permission_denied`), "Unavailable · process exited" (`unknown`, process gone).
- A field that was read and is genuinely empty says **"None"** in `--text-2` (e.g. no
  parent process). PID 4 has no executable file, so its path reads "None · kernel process".
- The table keeps "Unknown process" for the name column (SPEC §5.1 wording) and the
  Partial tag.

### 3. Lucide icons mapped one to one

`lucide-react`, size 14, `strokeWidth` 1.5 with `absoluteStrokeWidth` (a true 1.5 px line at
every size, matching the original glyphs; without it the stroke scales down to under 1 px at
14 px), `aria-hidden`, colour from `currentColor`. The canvas gets the same result with
`vector-effect: non-scaling-stroke`.

| Design glyph | Lucide | Where |
|---|---|---|
| Magnifier | `Search` | search field |
| Circular arrow | `RotateCw` | Refresh |
| Chevron | `ChevronRight` | row end |
| Cross | `X` | close panel, dismiss toast |
| Triangle | `TriangleAlert` | banner, callout, permission warning, scan-failed state (28 px) |
| Two squares | `Copy`, then `Check` for 1.5 s | path Copy / Copied |
| Magnifier with minus | `Radar` (28 px) | no listening ports |
| Magnifier | `SearchX` (28 px) | no matches |

The app mark (magnifier with two accent dots) is the brand mark, not an interface icon, so
it stays a custom SVG and also becomes the window and installer icon.

### 4. Fonts bundled from npm, Latin only

- `@fontsource-variable/inter` and `@fontsource-variable/jetbrains-mono`, imported once in
  the frontend entry; Latin subset only; `font-display: swap` (local, so no visible swap).
- No Google Fonts links anywhere; the CSP keeps `font-src 'self'`.
- OFL 1.1 texts for both go into a third-party notices file shipped with the installer.
- Fallbacks unchanged: Segoe UI and Cascadia Mono, so text is readable even before load.

### 5. Process descriptions from the executable itself

Replace the hand-written prose with two facts PortSleuth can actually read:

- **Description** row: the executable's own *FileDescription* and *CompanyName* from its
  Windows version resource (for example the text shown in Explorer's file properties),
  labelled "From file properties". No version resource or no access: "Unavailable".
  Linux: the row is hidden.
- **Context** line in `--text-2`, built only from scan data: "Started by pwsh.exe
  (PID 15332) · runs as dev · loopback only". Each part is dropped if its field is
  unavailable; nothing is guessed from the port number.

This reads the file's metadata only, never command lines, environment or memory, so it
stays inside constraint 5. It is a C5 extra; if it runs over, the Context line alone ships.

### 6. Two tiers: protected and caution

- **Protected** (never terminable) is exactly the CLAUDE.md list: PortSleuth, PID 0/4, and
  csrss, wininit, winlogon, services, lsass, smss in System32. One list in the Rust guard
  (C6.1); the UI asks the backend, it never decides. Terminate disabled with the hint
  "Protected Windows process. PortSleuth never ends it."
- **Unverifiable** (executable path unavailable): Terminate disabled, hint "Can't confirm
  which program this is, so it can't be ended safely." This follows from the identity
  re-check (pid + startTime + exePath) in constraint 3.
- **Caution** (everything else that runs as SYSTEM, LOCAL SERVICE or NETWORK SERVICE, or
  lives under the Windows directory, e.g. `svchost.exe`): Terminate stays enabled. The
  dialog adds a second callout in `--denied`: "This is a Windows service process. Other
  programs may depend on it. Windows will probably refuse without administrator rights."
  Cancel stays the default button.
- Everything else: the normal dialog.

### 7. Search: the spec's four fields, plus field prefixes

- Plain text matches port, local address, process name and PID (SPEC §5.3), instantly and
  locally. A leading colon (`:3000`) matches the port exactly.
- `user:` and `path:` prefixes search those fields on purpose. The path is only shown in
  the details panel, so a plain search that matched it would hide the reason for the match.
- Placeholder: "Search port, process, PID or address". No-match body: "Search covers port,
  address, process name and PID. Use user: or path: to search those."
