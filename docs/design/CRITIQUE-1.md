# Design critique, round 1 (C3.4)

Method: dual-agent Impeccable critique. Assessment A (design review against the brief,
handoff, PRODUCT.md, SHAPE.md, the Impeccable rubric and the taste skill's anti-patterns) and
Assessment B (detector plus browser measurements) ran as two isolated sub-agents and did not
see each other's output.

- **Target:** the static window shell from C3.3 (`src/App.tsx`, `src/components/`), at commit
  6817fdd, in the browser mock (`npm run dev`) at 960 × 600 and 1600 × 1000, with the
  default, `?fixture=empty` and `?fixture=error` data.
- **Out of scope by plan:** the table, toolbar and search (C4), details panel (C5), dialog and
  toasts (C6), and the deliberately inert switch and Refresh button.
- **Scope of fixes:** set by the C3.4 brief (at most five, polish only, one commit each), so
  Impeccable's follow-up questions were skipped. Questions skipped: the user's brief fixed the
  scope.

## Design health score (Assessment A, before fixes)

| # | Heuristic | Score | Key issue |
|---|---|---|---|
| 1 | Visibility of system status | 2 | Scan states exist only as 11.5 px status text; a failure only turned a 6 px dot red. No staleness age. |
| 2 | Match with the real world | 3 | Developer terms fit; "partial metadata" is jargon for students. |
| 3 | User control and freedom | n/a | No working actions in a static shell. |
| 4 | Consistency and standards | 3 | Three label sizes (11 / 11.5 / 12 px), three left gutters (12 / 14 / 16 px). |
| 5 | Error prevention | n/a | No input or destructive action on screen. |
| 6 | Recognition rather than recall | 3 | Labels everywhere; the user must work out the age from an absolute clock. |
| 7 | Flexibility and efficiency | n/a | Shortcuts are wired in C4. |
| 8 | Aesthetic and minimalist design | 3 | Calm and flat; platform and socket count appear twice. |
| 9 | Error recovery | 1 | A failure looked like loading, with grey text and no full message. |
| 10 | Help and documentation | 2 | Keycap hint present; "partial metadata" unexplained. |
| **Total** | | **17 / 28** | **Acceptable** (61%) |

Fixes C3.4a and C3.4c address the lowest scores (9 and 10). No re-score was run; round 2 is
C8.1.

## Design specificity

**Assessment A:** the details are authored but the outline is generic for the category. The
OKLCH tokens, mono counts, 1 px line grammar and IDE-style status bar are specific to
PortSleuth. Swap the mark and name, though, and the shell could belong to any dark developer
tool. The only element that carries the "safe and honest" position is the partial-metadata
note. Identity has to come from the table and details (C4, C5).

**Assessment B (detector):** `impeccable detect` on `src/App.tsx` and `src/components` found 0
issues. URL scans of the mock at 960 × 600 and 1600 × 1000, plus the error and empty fixtures
at 960 × 600, also found 0. The detector does not judge layout, so this is not "clean";
Assessment B could not confirm that the headless scan rendered the React content. Earlier in
C3.2 the only detector finding was "overused font" (Inter), which was kept by the user's
decision.

**Browser measurements (Assessment B):**
- Bundled Inter and JetBrains Mono were loaded.
- Bar heights were exactly 44 / 60 / 30 / 28 px.
- No horizontal overflow at either size.
- Both focusable controls showed a 2 px accent outline at 2 px offset on keyboard focus.
- Stat values compute to 16 px. That is `text-xl` in this theme, matching the handoff's
  summary role, and not a bug.

## What works

- Token and contrast discipline holds under measurement. Tertiary text is 5.66:1 on the
  surface, and control boundaries are 3.76:1. Status colours appear only on status, and the
  accent only on focus, the mark and the scanning dot.
- The states are honest: "—" before a scan, real zeros for an empty scan, no invented OS
  version or scan time, and correct plurals.
- Focus and semantics are solid: a visible ring, the switch named by its label, named
  regions and landmarks, and the final handoff column grid already in the table head.

## Findings and outcomes

| # | Sev. | Finding | Outcome |
|---|---|---|---|
| 1 | P1 | A failed scan barely registered: grey text, only the 6 px dot turned red, polite `status` region, long messages cut with no way to read them. | **Fixed** in 3bb977f (C3.4a): whole segment in the error colour, `role="alert"` on failure, full text in `title`. |
| 2 | P2 | Stat labels at 11 px / 400 while column heads and the status bar use 11.5 px / 500: three near-identical label sizes. | **Fixed** in ec05f47 (C3.4b): stat labels use the handoff's label role (11.5/16 · 500); DESIGN.md records that the role table beats `.ps-stat__label`. |
| 3 | P2 | "Partial metadata" is unexplained jargon, and the note should read as normal. | **Fixed** in c75e0bd (C3.4c): plain-language `title` saying why and that the ports are still listed. The amber triangle stays (see 9). |
| 4 | P3 | The Refresh button's accessible name included the keycap ("Refresh F5"). | **Fixed** in 63bf20b (C3.4d): `aria-keyshortcuts="F5"`, keycap `aria-hidden`. |
| 5 | P3 | Stat label and value were loose spans, so values were announced without labels. | **Fixed** in 8a47016 (C3.4e): `<dl>` with `<dt>` / `<dd>` pairs, layout unchanged. |
| 6 | P2 | Staleness is invisible: only an absolute clock, though auto-refresh is off at every launch. | **Deferred to C4.4**, which owns the age line (Resolution 1). Conflict to settle there: Resolution 1 says the age sits "under" the value, while handoff CSS (`.ps-stat__age`, `margin-left: 8px`) puts it inline. |
| 7 | P2 | "PID" (right-aligned) and "User" (left-aligned) heads sit 16 px apart and read as one label; rows will inherit this. | **Deferred to C4.2.** It is the handoff grid, so changing it needs the user's OK; judge it with real rows. |
| 8 | P3 | The status bar repeats the platform ("Windows") and the socket count already shown above. | **Deferred.** SPEC §6 requires the current platform in the status area and the handoff shows it there; the handoff's richer text ("Windows 11 · x64", scan duration) needs data the backend does not send yet. Scan duration arrives with `durationMs` in C4. |
| 9 | P3 | The amber TriangleAlert beside partial metadata signals "something is wrong" on every launch, against PRODUCT.md principle 4 (calm by default). | **Deferred, open question for the user.** The handoff draws this segment as `.ps-status--warn` with the triangle, and the handoff wins until the user decides. |
| 10 | P3 | Ragged left edge: mark at 14 px, stats and column heads at 16 px, status dot at 12 px. | **Deferred to C8.2** (type and layout). These are handoff values; aligning them on a 16 px edge needs the user's OK. |

## Persona red flags (Assessment A)

- **Alex, power user:** reads the summary strip, not the status bar, so a failed scan looked
  like loading (fixed by #1). Has to work out freshness from "18:00:00" (#6).
- **Sam, screen reader and keyboard:**
  - Failure was announced politely, not as an alert (fixed by #1).
  - Stats were unlabelled values (fixed by #5).
  - Refresh's name included "F5" (fixed by #4).
  - The focus ring and switch name were already fine.
- **Riley, stress tester:** a long real backend error was truncated with no way to read it
  (fixed by #1, via `title`).
- **Mid-task developer with EADDRINUSE (PRODUCT.md):** the amber triangle reads as a problem
  (#9); students do not know "metadata" (fixed by #3).

## Minor observations

- Bar contents sit on half-pixel y positions because the 44 / 28 / 30 px heights include the
  1 px border. It is crisp at 100%. **Deferred to C8:** check at 125% Windows scaling in the
  Tauri window.
- Surface versus background contrast is 1.06:1, so the bars are separated only by borders.
  Intended (flat by design); no action.
- "18:00:00" in 16 px mono is the heaviest value in the strip although a clock is the least
  important number. **Open question for C4.4:** whether freshness belongs in the status bar.
- The handoff shadow tokens use pure black where the taste skill prefers tinted shadows.
  Nothing on screen uses them yet. **Deferred to C6** (toast and dialog).
- The table placeholder keeps its normal line during a failed scan. **Deferred to C4.5**, when
  the error empty state replaces the placeholder.

## Questions to consider

1. Should partial metadata carry a warning icon at all, or a quiet tertiary note, to match
   "calm by default"? (Finding 9.)
2. Does "Last refreshed" earn 16 px mono in the summary strip, or does freshness belong next to
   the scan status? (C4.4.)
3. Until the status bar can show something only it knows (OS build, scan duration), should it
   show less rather than repeat the top bar? (Finding 8.)

## Run notes

- **Assessments:** independent. A and B ran as isolated sub-agents in their own browser tabs,
  and B's results were held back until A finished.
- **Detector:** the CLI scan and four URL scans ran with exit code 0 and no findings.
- **Not used:** the browser overlay and Impeccable's live server. Both were read-only runs
  with no script injection, so no overlay was shown.
- **Snapshot:** none written to `.impeccable/critique/`. Reports stay local in this file
  (CLAUDE.md: `REPORTS OFF`), so there is no trend line; this is round 1.
- **Cleanup:** the mock dev server started for the critique was stopped after the run.
