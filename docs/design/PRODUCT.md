# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

(A React + TypeScript interface in a Tauri 2 desktop window on Windows 10/11 x64. It is web
technology in a native window, not a website: no routing, no responsive phone layout, minimum
window 960 × 600.)

## Users

Primary (confirmed C3.1): a Windows developer in the middle of a task who has just hit
`EADDRINUSE` / "address already in use", or needs to know what is on a port. They want the
owning process within seconds, may end it, and then go back to their work. They are fluent with
ports, PIDs and terminals and usually arrive with one port number in mind.

The same flow serves the other groups in `docs/SPEC.md` §2: developers running Docker and
databases alongside their own services, students meeting an occupied-port error for the first
time, and anyone else who needs to identify a process bound to a local TCP port. No separate
novice mode is planned.

## Product Purpose

Show which local processes are listening on TCP ports, explain each one with the metadata the
OS actually exposes, and offer a safe way to stop one after explicit confirmation. Success: a
user goes from "port 3000 is taken" to knowing exactly which program holds it, and freeing it
if they choose, in a few seconds and without a terminal.

## Positioning

Confirmed C3.1: **safe and honest**, then fast, focused and local.

- **Safe:** termination is never automatic, never triggered by a filter and never offered as
  "kill all". The process identity (PID + start time + executable path) is re-checked right
  before terminating. Protected Windows processes and PortSleuth itself can never be ended.
  No privilege escalation.
- **Honest:** every listening socket is shown, even when its process cannot be read. Missing
  data reads "Unavailable · <reason>" and is never guessed, including from the port number.
- netstat, Resource Monitor and TCPView show the same sockets; PortSleuth's claim is the
  combination of these guarantees in a fast, single-purpose window.

## Operating Context

- Used beside a terminal, editor and browser, often after a failed `npm run dev`, `docker
  compose up` or database start. Short sessions: open, find, act, close.
- Runs unelevated. Many system processes therefore show partial metadata; that is normal and
  must read as normal, not as an error.
- Fully offline. No network calls, telemetry, accounts or remote assets.

## Capabilities and Constraints

- Lists TCP sockets in LISTEN state, grouped as binding groups (port + PID), with local
  address, process name, PID, user and executable path where available.
- Manual refresh; auto-refresh is optional, off at every launch, 5 s when on.
- Instant local search (port, address, process name, PID; `:port` exact; `user:` and `path:`
  prefixes) and quick filters (All, Common dev ports, Unknown process).
- Details panel for the selected group; terminate behind a confirmation dialog.
- Hard constraints live in `CLAUDE.md` (constraints 1–7): no shell from the frontend, no
  plugins without approval, strict CSP, no command lines, environment variables or secrets
  read, no invented data, $0 and local-first.
- Terminology: listening socket, binding group, metadata status (`available`, `partial`,
  `permission_denied`, `unknown`), process identity, protected process (CLAUDE.md, Shared
  concepts).
- Linux comes later behind the Rust platform adapter; macOS is out of scope.
- Theme: System (follows Windows), Dark or Light from a control in the top bar; System at first launch; the choice is kept on this computer (C8.3).

## Brand Commitments

- Name: **PortSleuth**. App mark: a magnifier with two accent dots (custom SVG, from the
  design handoff); it is also the window and installer icon.
- Voice: plain, factual, short. States what happened and what the user can do. No jokes in
  error or danger copy, no marketing words.
- Visual direction is fixed by `docs/design/BRIEF.md` and the design handoff
  (`design/HANDOFF_SUMMARY.md`), which takes precedence.

## Evidence on Hand

- IPC fixtures from the real backend shape: `fixtures/ipc/` and `src/lib/mock/fixtures.ts`
  (the browser mock).
- Measured scan time: median about 9 ms (`docs/BENCHMARKS.md`).
- Gate G1 cross-check against `Get-NetTCPConnection` and netstat (`docs/PROGRESS.md`).
- No users, testimonials, download counts or press exist. Do not fabricate any.

## Product Principles

1. **Show everything, guess nothing.** Every socket appears; unreadable fields say why.
2. **The user decides.** PortSleuth informs and confirms; it never acts on its own.
3. **Seconds, not minutes.** From launch or Ctrl+F to the answer in a few keystrokes.
4. **Calm by default.** Partial metadata on system processes is expected, not alarming;
   colour and emphasis are kept for what needs action.
5. **Local and quiet.** Nothing leaves the machine; nothing runs in the background.

## Accessibility & Inclusion

Target: **WCAG 2.2 AA** (confirmed C3.1). Text contrast at least 4.5:1, control boundaries
3:1, visible focus on every interactive element in both themes, every action reachable by
keyboard, screen-reader names and roles for rows, switches, dialogs and status, and
`prefers-reduced-motion` honoured. Verified in C7.2.
