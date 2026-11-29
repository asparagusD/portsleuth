# Main window: shape plan

Impeccable `shape` output for the main window (SPEC §6). Intent only, no CSS: values come
from the handoff (`design/HANDOFF_SUMMARY.md`) and [`DESIGN.md`](DESIGN.md). Status: approved by the
user in C3.1 (2026-11-29) without changes.

## 1. Job and audience

A Windows developer mid-task, usually holding one port number, wants the owning process within
seconds and may end it ([`PRODUCT.md`](PRODUCT.md)). Impeccable mode: **Operate**. There is
one surface, the main window, with a details panel, a confirmation dialog and toasts layered
on it.

## 2. Outcome

- **Primary task:** port → process → (optionally) terminate, without the mouse if wanted:
  Ctrl+F, type `:3000`, ↓, Enter, then Terminate… and confirm.
- **Success:** the right row is obvious at a glance; the user knows what the process is and
  whether PortSleuth can end it before opening the dialog.
- **Product truth to carry:** every socket is listed; unreadable fields say why; Terminate is
  available only where the backend says it is safe to offer.

## 3. Direction

The handoff is the visual authority (established world, no concept round). Structure is a
single fixed column, top to bottom:

1. **Top bar** (44): app mark, "PortSleuth", platform badge ("Windows"), spacer, Auto-refresh
   switch (off at launch; "5 s" meta only while on), Refresh button with F5 keycap.
2. **Summary strip:** Listening sockets, Unique ports, Processes, Last refreshed, as mono
   values with dividers and no cards. Under Last refreshed, while auto-refresh is off, a
   relative age ("2 min ago") that turns warn after 5 minutes.
3. **Toolbar:** search (placeholder "Search port, process, PID or address"; Ctrl F keycap,
   Esc when filled), quick filters All / Common dev ports / Unknown process with mono counts,
   count label ("15 ports" or "4 of 15 ports") on the right.
4. **Body:** the table, plus the **details panel** (360 at 1200 wide, 312 at 960) docked on
   the right when a row is open. The table narrows rather than being covered.
5. **Status bar** (28): scan status ("Scan complete · 22 sockets · 41 ms"), permission note
   ("Not elevated · 2 processes have partial metadata"), "Auto-refresh paused" when relevant,
   spacer, "Windows 11 · x64".

**Focal point:** the Port column (mono, 13/500), then the process name. Everything else is
quieter text. **Terminate** lives only in the details panel footer and the dialog, never in a
row.

## 4. Scope and boundaries

- Built across C3.3 (shell), C4 (toolbar, table, states), C5 (panel), C6 (dialog, toasts).
  This plan is the reference for all four; C3 builds only the static shell.
- Untouched: the backend contract (`src/lib/types.ts`), the security baseline, and the
  handoff's tokens.
- Anti-goals: dashboard cards or charts, a hero or welcome screen, per-row terminate buttons,
  colour-coded rows, auto-dismissing danger messages, any animation that plays without a user
  action (except the loading pulse).

## 5. States (SPEC §6, all nine)

| # | State | What the window shows |
|---|---|---|
| 1 | Initial loading | 10 skeleton rows at real row height; stats "—"; status "Scanning…" with pulsing dot; Refresh disabled. |
| 2 | Results | Table of binding groups; status "Scan complete · N sockets · T ms". |
| 3 | No listening ports | Centred empty state in the table area (Radar icon, "No listening TCP ports", Refresh button). Stats show 0, not "—". |
| 4 | No matches | Empty state (SearchX icon, "No ports match "nginx"", body explaining search scope and `user:` / `path:`), "Clear search and filters" button. |
| 5 | Partial metadata | Row keeps port, address and PID; name reads "Unknown process" with a small Partial tag; status bar note counts them; panel fields read "Unavailable · access denied". Calm, not an error. |
| 6 | Scan failure | With earlier results: table kept, error banner above it with Retry, status in error colour. With none: error empty state (TriangleAlert, message, primary Retry). |
| 7 | Terminate confirmation | Alert dialog over a scrim: "Terminate {name}?", Process / PID / Path / Ports held, data-loss callout; service-account processes get a second caution callout. Danger button on the left, Cancel (focused, default ring) on the right. |
| 8 | Terminate success | Toast "{name} terminated" with "PID N has ended. Port P is free."; list refreshes; panel closes. |
| 9 | Terminate failure | Toast for permission denied, already exited, or identity changed (terminate cancelled), each with its reason; nothing else changes. |

Extra states from CD1.3: stale age warning (auto-refresh off for more than 5 min); "This port
is no longer listening" banner in a greyed panel when the open group disappears on refresh;
Terminate disabled with a hint for protected and unverifiable processes.

**Data ranges:** typical 15–40 groups (G1 saw 31 sockets); design for 0, 1 and about 300
groups (the `?fixture=large` mock). Process names up to about 40 characters and paths up to
260 characters truncate with an ellipsis; the full value is in the panel and in a title
tooltip. Up to about 4 addresses per row as chips; beyond that, "+N".

## 6. Interaction and layout

- **Keyboard (from the brief and the handoff prototype):**
  - Ctrl+F focuses search; F5 refreshes (ignored while a scan runs, never overlapping).
  - ↑ / ↓ move the selection through visible rows (not while typing or while the dialog is
    open); the table is one tab stop with roving focus.
  - Enter or click opens the details panel for the selected row. While the panel is open,
    ↑ / ↓ update it in place.
  - Esc, first match wins: dialog open → close it; focus in search with a query or filter →
    clear both; panel open → close it and return focus to its row.
  - Tab order: top bar → search → filters → table → panel → toasts.
- **Mouse:** a row click selects and opens; hover tints the row; chevron at row end.
- **Feedback:** Refresh shows busy state in the button and status bar; filters apply
  instantly with no rescan; Copy path turns into Check for 1.5 s; toasts enter with fade
  plus 6 px rise and are dismissable.
- **Sizes:** at 960 × 600 with the panel open (main column ≤ 700 px), User column and count
  label hide and columns tighten (container query). At 1920 × 1080 and above, the window
  fills: Address, Process and User grow by fraction, Port and PID stay fixed, panel stays
  360. No centred max-width container.
- **Screen readers:** rows expose port, process and PID as their name; switch has
  `role="switch"`; dialog is `alertdialog`; scan status is a polite live region; toasts are
  `status`, errors `alert`.

## 7. Constraints and open decisions

- Constraints: WCAG 2.2 AA; reduced motion removes all animation; bundled fonts; Lucide
  icons; no data PortSleuth did not read; the UI asks the backend whether Terminate is
  allowed and never decides itself.
- **Gaps (not in the handoff; decide in the chunk named):**
  - Light-theme and 960 versions of state and toast screens: derive from the tokens (C8).
  - Toast timing and stacking: proposed success 5 s auto-dismiss, failures stay until
    dismissed, newest on top, at most 3 (C6.3).
  - Below 960 × 600: not reachable (window minimum).
  - Sorting: sortable headers with `aria-sort` (C4.2 brief); default port, then PID. Column
    resizing: none in the MVP.
  - One port held by several PIDs: one row per (port, PID), adjacent because of the sort
    order (C4.2).
  - Linux badge and status text: "Linux" plus distro if readable (Linux chunk).
  - "Started" for older processes: absolute local date and time, with a relative day
    ("Today", "Yesterday") when recent (C5.2).
  - Copy for other terminate failures (for example a protected process reached via a stale
    row): generic "PortSleuth did not end {name}" plus the backend's reason (C6.3).
  - Theme control: System / Dark / Light radio group in the top bar, before Auto-refresh; System at first launch (C8.3).
