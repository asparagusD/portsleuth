# Design critique, round 2 (C8.1)

Method: dual-agent Impeccable critique, as in round 1. Assessment A (design review against
PRODUCT.md, BRIEF.md, DESIGN.md, SHAPE.md, the Impeccable rubric and the taste skill's AI
tells) and Assessment B (detector plus browser measurements) ran as two isolated sub-agents.
They ran one after the other because both used the app's single real window, and neither saw
the other's output.

- **Target:** the whole UI at commit fceb30e (main after C7), in all nine SHAPE.md §5 states.
- **Browser mock** (`npm run dev` page at `localhost:1420`):
  - 960 × 600 and 1920 × 1080;
  - fixtures `?hold=scan` (new: the first scan never answers, so state 1 can be inspected),
    default, `empty`, `error`, `flaky`, `edge` and `large`;
  - every `?terminate=` outcome;
  - light theme forced with `data-theme` for inspection.
- **Real window:** `npm run tauri dev` with WebView2 remote debugging on 127.0.0.1:9222, read
  with real scan data and `scripts/test-servers.mjs` running. Looked at:
  - results and partial rows;
  - the details panel (node.exe, the WebView2 child, svchost, lsass);
  - the terminate dialog at 1200 px and at 960 × 600 (emulated). It was opened only to look:
    the danger button was never activated and nothing was terminated.
  - Real-window captures stayed in a scratch folder; no user name or path is quoted here.
- **Scope of fixes:** set by the C8.1 brief and decision D4: top five, polish only, one commit
  each. Then the brief's needs-you step ("anything still generic or off?"), which the user handed
  back to Claude Code to judge. Questions skipped: the brief fixed the scope.

## Design health score (Assessment A, before fixes)

| # | Heuristic | Score | Key issue |
|---|---|---|---|
| 1 | Visibility of system status | 3 | Scan, busy, stale age and toasts are clear. Why Terminate… was inert showed only in a tooltip, and the permission note is truncated at every width. |
| 2 | Match with the real world | 3 | Developer terms fit. "backend did not answer", "Metadata" and "Partial · access denied" leak jargon for students. |
| 3 | User control and freedom | 3 | Esc works at every layer, Cancel is the default, clearing the search is one key. No undo, which is inherent to the task. |
| 4 | Consistency and standards | 3 | Cohesive system. Toast titles name the process in some outcomes and not in others. |
| 5 | Error prevention | 3 | Strong dialog. The panel offers Terminate… for processes the backend always refuses (finding 6). |
| 6 | Recognition rather than recall | 3 | Keycaps and labels are visible. The inert reason was hover-only, and other ports held by the PID appear only in the dialog. |
| 7 | Flexibility and efficiency | 2 | Shortcuts work. ↓ or Enter in the search did nothing: 9 Tabs to the first row, the 8th on a sort header. |
| 8 | Aesthetic and minimalist design | 3 | Calm and flat in the mock. Real data showed a wall of amber Partial tags and a repetitive Limitations list. |
| 9 | Error recovery | 3 | Plain titles, next steps, collapsed Details, results kept. Two toasts contradicted themselves ("Refresh to check again. The list has been refreshed."). |
| 10 | Help and documentation | 2 | No help surface. Search syntax is taught only in the no-match state. |
| **Total** | | **28 / 40** | **Good** (70%). |

Round 1 scored 17/28 (61%) on the static shell, where 3, 5 and 7 could not be scored. No
re-score was run after the fixes. The fixes target heuristics 7, 6, 9, 8 and 1.

## Design specificity

**Assessment A:** mostly authored for PortSleuth now. Round 1 found the "safe and honest"
position in one element. It now shows in nearly every state:
- "Unavailable · <reason>" and the Limitations list;
- the kept-results banner with its timestamp;
- "Nothing on this computer was changed" on scan failure;
- **Ports held** in the dialog;
- toasts that claim a port is free only when the rescan shows it.

The chrome (top bar, summary strip, status bar) is still typical of a dark IDE-style tool. That
is acceptable for an Operate surface: identity lives in the data grammar and the terminate flow.

Taste-skill AI tells:
- **Clean:** no gradients, glows, gradient text, card grids, `:active` push transforms, filler
  copy or fake numbers.
- **Residual:** pure-black shadow tokens in dark, and relative-age prose ("6 min ago") set in
  16 px mono as the heaviest value in the strip.

**Assessment B (detector):**

| Scan | Result |
|---|---|
| `detect` CLI on `src/App.tsx` and `src/components` | 0 findings. It is a regex-only scan of .tsx files, which the detector itself calls an undercount. |
| URL scans of six mock URLs at 960 × 600 and 1920 × 1080 | 2 rules (below). The scans saw rendered React content. |
| `detect --cdp 9222` on the real window | 0 findings. |

The two URL findings:
- `pulsing-dot` (warning) on `?hold=scan`: a false positive. The 6 px dot pulses only while a
  scan is running, which is the rule's own exception, and reduced motion stops it.
- `flat-type-hierarchy` (advisory) on `empty` and `error`: the 13 px app-name h1 next to the
  14 px state heading. The detector notes that weight separates them. Kept.

**Browser measurements (Assessment B):**
- Inter and JetBrains Mono load.
- Every port, PID, address and stat value is mono with tabular numerals.
- No horizontal overflow at either size, with the panel open or closed, including `edge` at
  960 px.
- Focus ring: 2 px accent at 2 px offset, inset on rows, in both themes.
- Text contrast passes everywhere except the inert Terminate… button (2.31:1 dark, 2.38:1 light;
  fixed by C8.1b).
- Left edges: mark at x 14, status dot at 12, everything else at 16. Bar contents sit on
  half-pixel y positions (round 1's observation, still true).

## What works

- **Honesty is the visible design system:**
  - missing fields say why;
  - nothing is invented before the first scan;
  - "Port P is free" only when the rescan shows it.
- **The terminate moment is the product's best:**
  - `alertdialog` with Cancel focused and ringed; Enter blocked on the danger button;
  - an outlined (never filled) danger button;
  - Ports held shows the blast radius.
- **Token and data-type discipline:** 36 px rows, flat 1 px structure, the accent only on
  focus, selection and primary, and a light theme that holds up.

## Findings and outcomes

Ranked by severity, then by how often a user meets them.

| # | Sev. | Finding | Outcome |
|---|---|---|---|
| 1 | P1 | No keyboard path from search to result. SHAPE §2's "Ctrl+F, `:3000`, ↓, Enter" stalled in the search; reaching a row took 9 Tabs, and a hurried Enter on the 8th re-sorted the table. | **Fixed** in fadc491 (C8.1a): ↓ selects and focuses the first row, Enter also opens it when it is the only match. |
| 2 | P2 | An inert Terminate… explained itself only in a hover tooltip; at 45% opacity (2.3:1) it looked broken. The handoff draws an always-visible hint. | **Fixed** in 868e4a1 (C8.1b): the hint is always shown beside the button ("Asks for confirmation first." or the reason) and is its description. |
| 3 | P2 | Still-exiting and failed toasts contradicted themselves: "Refresh to check again. The list has been refreshed." | **Fixed** in b136e38 (C8.1c): after a rescan the toast says what it shows for the PID ("still shows PID N listening on port P", or "no longer shows PID N"). |
| 4 | P2 | Address chips were cut mid-value (a LAN address cut after its third octet with the panel open in the real window), and with two or three addresses nothing said one was hidden. | **Fixed** in 53567b1 (C8.1d): only whole chips are shown; the rest are counted in "+N". |
| 5 | P3 | The same 30-word "Windows denied access…" sentence repeated for path, user and start time, pushing the panel's content out at 960 px. | **Fixed** in 2e058ea (C8.1e): one entry per reason, naming every field. |
| 6 | P1 | Terminate… eligibility in the panel disagrees with the backend. PortSleuth's own WebView2 child shows an enabled Terminate… that the guard always refuses. lsass shows "Can't verify…" rather than "protected". The service-account caution callout (Resolution 6) does not exist. | **Fixed** in bfcf56d and 205246e (C8.5a/b, added to C8 at the user's request): `ProcessDetails.termination` from the guard's own rules on a read-only snapshot. The WebView2 child is now inert ("PortSleuth started this process"); denied processes such as svchost and lsass say "Windows won't let PortSleuth read this process" (lsass's System32 path can't be read unelevated, so "protected" would be unconfirmed); caution processes get the dialog's service callout. |
| 7 | P2 | A wall of amber "Partial" tags on real data (8 of 15 visible rows), outshouting the user's own processes, against PRODUCT.md principle 4. | **Fixed** in 6b0c32e (C8.1f), the needs-you adjustment: neutral outline tag in the table; the panel keeps the status colour. Changes a handoff value. |
| 8 | P2 | Rows stretch apart at 1920 × 1080: the process starts 647 px right of the port, the PID about 1300 px away. | **Deferred to C8.2** (layout, already planned): cap the fractional columns. |
| 9 | P3 | Ragged left edge (mark 14, status dot 12, the rest 16) and half-pixel bar contents. | **Deferred to C8.2** (decision D2 approved the 16 px edge). |
| 10 | P3 | The panel hides the blast radius until the dialog: it never says the PID also holds other ports. | **Deferred:** adds information, so beyond polish. Candidate for C8.2 or a follow-up ("Also listening on 5173, 8080"). |
| 11 | P3 | The status-bar permission note is a backend sentence of about 190 characters, truncated even at 1920 px. | **Deferred:** shown word for word by decision C4.5. Shortening it to a count with the sentence on hover needs that decision revisited (C8.2). |
| 12 | P3 | Toast titles name the process in some outcomes only ("Permission denied", "Terminate cancelled", "Protected process"). | **Deferred:** those titles are handoff copy. |

## Persona red flags (Assessment A)

- **Alex, power user:**
  - ↓ or Enter from the search was dead (fixed by 1).
  - Reaching Terminate… from an open row takes four Tabs.
  - The persistent denied toast has to be dismissed by hand.
- **Sam, screen reader and keyboard:**
  - The inert reason was exposed through `aria-describedby` only while focused; it is now also
    visible (fixed by 2).
  - "Unavailable" cells in the table give their reason only through `title`, which screen readers
    announce unreliably.
- **Riley, stress tester:**
  - Terminate… offered, then refused, for PortSleuth's own WebView2 child (fixed by 6).
  - Chips cut mid-value (fixed by 4).
  - Toast copy contradicted itself (fixed by 3).
- **Mid-task developer with EADDRINUSE (PRODUCT.md):**
  - The `:3000` path stalled at the keyboard (fixed by 1).
  - Amber tags on system rows outweighed their own node.exe rows (fixed by 7).
  - Only the dialog revealed that the node PID held three ports (finding 10).
- **Student meeting an occupied port for the first time:**
  - "PortSleuth's window could not reach its backend" and "Metadata: Partial · access denied" are
    jargon.
  - The "Unknown process" filter label reads like an error.

## Minor observations

- **Search placeholder:** clipped under its keycap at 960 px with the panel open. A shorter
  placeholder for narrow containers would fix it.
- **Panel binding chips** show "0.0.0.0" without ":port"; the handoff shows `addr:port`.
- **Loading state:** "All" shows as pressed and the filters are live with no counts. Harmless.
- **Shadow tokens** are still pure black in dark (round 1 deferred this to C6; it was not done).
  Candidate for C8.4.
- **Motion:** the browser pane and the real window both reported `prefers-reduced-motion:
  reduce`, so the 150/200 ms motion was not observed. The global reduced-motion rule works.
- **Mock limitation:** after a mock "terminated" result, the row stays listed (the mock keeps no
  state). C8.4 screenshots of state 8 need this in mind.
- **Grouped limitation wording:** "Process name and parent PID unavailable: Windows did not report
  it for this process." The pronoun is the backend's; left for a wording pass.

## Round 1's deferred items

- **#8, status bar repeats the top bar:** partly resolved. The scan segment now carries something
  only it knows (the duration). "Windows" still duplicates the badge (finding 11 and question 3).
- **#10, ragged left edge:** still present. C8.2, under D2.
- **125% half-pixel note:** still present in code: bar contents at y 7.5, 12.5, 13.5 and 576.5.
  Not checked at real 125% scaling. Drawing the bar borders as inset shadows would make every
  content box land on whole pixels at any scale (C8.2).
- **Question 3, should the status bar show less:** yes. Keep the scan segment, shorten the
  permission note to a count, and give the right segment something only it knows.

## Questions to consider

1. Real data showed 13 of 18 processes as partial. Is Partial a status at all, or the normal case
   that should stay silent in the table and be explained only in the panel?
2. Should "Ctrl+F, `:3000`, Enter" be the whole product, with Enter on a single match opening the
   panel (now true) and the panel making its next step obvious?
3. The user's own processes (same account, readable path) are the ones people end. Should they
   sort or group above system rows by default?

## Run notes

- **Assessments:** independent. A ran first, then B, because both touched the single real window.
  A put the window back as found (selection, search, emulation) and closed its connection. B
  only ran `detect --cdp` and one read-only `/json/list` request against it.
- **Browser tabs:** each assessment used its own new tab, reset its viewport and closed it.
- **Detector:**
  - CLI scan exit 0, no findings.
  - Twelve URL scans: exit 2 on `?hold=scan`, exit 0 elsewhere.
  - CDP scan exit 0.
- **Not used:** the overlay and the live server. Both runs were read-only with no script injection.
- **Snapshot:** none written to `.impeccable/critique/`. Reports stay local in this file
  (CLAUDE.md: `REPORTS OFF`), so there is no stored trend line; the trend is 17/28 (round 1,
  shell only), then 28/40.
- **Cleanup:** real-window captures stayed in the session's scratch folder, outside the repo.
- **Fix verification:** each fix was checked in the mock (and C8.1d and C8.1f also in the real
  window, read-only) before `npm run verify` and its commit.

## Final polish pass (C8.4)

After C8.1 to C8.3 and C8.5, an Impeccable polish pass covered the whole path in the browser
mock: loading, results, empty, no match, partial panel, both failure states, dialog, toasts and
the theme control, at 960 × 600 and 1920 × 1080, dark and light. Two fixes, each its own commit:

- **C8.4a** (8428db0): a cut search placeholder ends with "…" (at 960 px with the panel open it
  stopped mid-phrase under the keycap). Minor observation above.
- **C8.4b** (2a5b361): the dark theme's toast and dialog shadows use the scrim's cool near-black
  instead of pure black (round 1 deferral, minor observation above).

The current path logged no console errors: the panel, the dialog, a mock confirm, both theme
switches and a refresh, with errors captured from a fresh load. The pane also showed older
entries from earlier dev sessions and blob-worker CSP refusals from tooling injected into the
page; the app creates no workers.

### Detector findings and their resolution

The detector was the vendored launcher (`.claude/skills/impeccable/scripts/impeccable`), not
`npx impeccable`. `npx` would download a package from the npm registry, which the no-network
and vetted-dependency constraints (CLAUDE.md 6 and 7) rule out.

| Scan | Finding | Resolution |
|---|---|---|
| `detect src/` | `overused-font` (warning), `src/styles/fonts.css:7`, Inter | **Justified, kept.** Inter + JetBrains Mono come from the handoff and were kept by the user's decision in C3.2 (PROGRESS.md decisions; DESIGN.md "Overrides"). Bundled locally. |
| URL scans `?fixture=empty`, `?fixture=error` (960 × 600, 1920 × 1080) | `flat-type-hierarchy` (advisory): 13 px app-name h1 next to the 14 px state heading | **Justified, kept.** An Operate window's app name stays small on purpose (DESIGN.md: no oversized headings). The state heading is separated by weight (600) and position, which the detector itself notes. Advisory only. |
| URL scan `?hold=scan` (both sizes) | `pulsing-dot` (warning) on the 6 px status-bar dot | **False positive.** The dot pulses only while a scan is running, which is the rule's own exception for live data. Reduced motion stops it (DESIGN.md rule 6). |
| URL scans `/`, `?fixture=edge` (both sizes) | none | — |

### Still deferred, with reasons

- Toast titles that omit the process name (finding 12): handoff copy.
- The status-bar permission note shortened to a count (finding 11): shown word for word by
  decision C4.5.
- "Also listening on" in the panel (finding 10): adds information, so beyond polish.
- Binding chips without ":port": the port heads the panel, and repeating it on every chip adds
  noise in a 312 px column.
- The pronoun in grouped limitations ("did not report it"): the backend's sentence; a Rust
  wording pass.
- Real-window checks of the theme control and of 125% Windows scaling: not run in C8; the
  numbers above are from the browser mock at 100%.

### Screenshots

`docs/screenshots/`: browser mock only (decision D3: never the real window, which shows this
machine's processes, user names and paths), dark theme, 1200 × 760, reduced motion. Captured by
Claude Code with headless Microsoft Edge over the DevTools protocol from a scratch script
outside the repo, at the user's choice, because Python Playwright (webapp-testing) is not
installed.

| File | State |
|---|---|
| `results.png` | Results (state 2), six binding groups |
| `details-panel.png` | Details panel open on port 3000 (node.exe) |
| `terminate-dialog.png` | Terminate confirmation (state 7), Cancel focused |
| `empty.png` | No listening ports (state 3) |
| `error.png` | Scan failure with no earlier results (state 6) |
| `partial.png` | Partial metadata (state 5): panel for an access-denied process, Terminate inert with its reason |
