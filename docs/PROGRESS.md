# PortSleuth progress

Tick an item in the same commit that completes it (`atomic-commit` skill). Planned times are
estimates made at C0. Fill in the actual time when a chunk closes.
Gate criteria marked *(proposed)* are confirmed when the chunk starts.

## C0 foundation

Time: planned 1 h / actual 0.6 h (36 min wall clock, 17:44–18:20 on 2026-11-28, including waits for user decisions)

- [x] C0.1 environment+repo
- [x] C0.2 design skills
- [x] C0.3 repo graph
- [x] C0.4 CLAUDE.md+skills
- [x] C0.5 progress docs

## CD1 design handoff (optional)

Time: planned 0.5 h / actual —

- [ ] CD1.1 brief
- [x] CD1.2 receive handoff
- [x] CD1.3 resolve design conflicts
- [x] CD1.4 sync canvas

## C1 scaffold

Time: planned 2 h / actual 2.9 h (172 min wall clock, 19:00–21:52 on 2026-11-28, branch created to
PR #4 merged, including waits for user checks and about 20 min of CI runs). 45% over the planned
2 h, under the 50% stop rule; the C1 brief's own estimate was 1.25 h. Most of the overrun: the
dev-CSP investigation (C1.2) and pinning 36 transitive crates to the 14-day rule (C1.1).
Order (approved 2026-11-28): C1.1 → C1.4 → C1.2 → C1.3 → C1.5 → C1.6, so every subchunk after
the scaffold commits behind the full standard checks with its tests.

- [x] C1.1 Tauri scaffold
- [x] C1.2 security baseline
- [x] C1.3 backend layout+ping
- [x] C1.4 standard checks
- [x] C1.5 browser mock
- [x] C1.6 Windows CI

First CI run (C1.6, commit 6e0feb0, whose message has a placeholder instead of this link):
[run 46157709674](https://github.com/asparagusD/portsleuth/actions/runs/46157709674), success in
6m25s on windows-latest with Node 22 and rustc 1.100.1, no annotations or warnings.

Plan (estimates exclude lockfiles, icons and generated graph files):

- **C1.1** (~210 lines, may split a/b): template generated in a scratch folder and copied in
  selectively; `package.json` merged by hand to keep the graph scripts. Greet demo, logos and
  `App.css` dropped. Window "PortSleuth" 1200×760, min 960×600; identifier
  `io.github.asparagusd.portsleuth`. Needs you: window title, size and minimum size.
- **C1.4** (~150): ESLint (`no-restricted-imports` on `@tauri-apps/api/core` outside
  `src/lib/api.ts`), Vitest, typecheck, rustfmt, clippy `--all-targets -D warnings`,
  cargo test, `tools/verify.mjs` sequential runner, `rust-toolchain.toml`.
- **C1.2** (~100): remove the opener plugin and its capability; minimal core permissions;
  app commands behind `AppManifest` permissions; strict CSP with `ws://localhost:1420` in
  `devCsp` only; `withGlobalTauri` off, `freezePrototype` on. A Rust test fails on any plugin,
  missing CSP, `unsafe-*` or wildcard permission. Needs you: no CSP violations in devtools.
- **C1.3** (~190): `errors.rs` (`AppError` as `{ kind, message }`), `models.rs`,
  `commands/mod.rs` (`ping`), `platform/{mod,windows,linux}.rs` (platform name by `cfg` only),
  `src/lib/{types,api}.ts`, shared JSON fixtures in `fixtures/ipc/` checked by Rust and TS
  tests. Graph layer rule fixed so `src/lib/api.ts` and `src/lib/mock/` are the API layer.
  Needs you: window shows the ping result.
- **C1.5** (~150): `src/lib/mock/` behind `MODE === 'mock'` (dynamic import), "Mock data"
  badge, `?scenario=` switch for ok and each error kind; `api.ts` throws if mock mode runs
  inside Tauri; `tools/check_no_mock.mjs` fails the build if the mock sentinel is in `dist/`.
  Ping and error fixtures only; scan fixtures wait for C2.1.
- **C1.6** (~60): `.github/workflows/ci.yml` on `windows-latest` (push to `chunk/**`, PRs to
  `main`), `contents: read`, actions pinned to release tags looked up at the time, `npm ci`
  then `npm run verify`.

Scaffold conflicts to handle:

- The generator aborts or overwrites in a non-empty repo: generate elsewhere, copy selectively.
- The template's `beforeDevCommand` is `npm run dev`, which is the mock server here: add
  `dev:tauri` (plain `vite`) and point `beforeDevCommand` at it.
- `graph:check` needs purposes for lockfiles, `src-tauri/.gitignore` and `src-tauri/icons/**`;
  the generated `.vscode/extensions.json` is dropped.
- SPEC §8 shows only `main.rs`; Tauri 2 uses `lib.rs` with `run()` plus a thin `main.rs`.
  Following Tauri. Tailwind and shadcn wait for C3.2.
- Template dependency ranges may resolve to releases under 14 days old: each direct
  dependency is checked and pinned back if needed. Template icons stay as placeholders until
  the custom mark replaces them (C9.1 at the latest).
- The no-mock build check adds a standard check: CLAUDE.md's list is updated in C1.5.

## C2 discovery

Time: planned 3 h / actual 3.0 h (183 min wall clock, 21:54 on 2026-11-28 to 00:57 on
2026-11-29, planning to PR #5 merged, including waits for user checks and decisions). On the
planned 3 h and under the approved plan's 3.5 h; the close-out brief's 2.0 h figure would put it
53% over. Most of the extra time: the svchost owner investigation (C2.3, reverted, see DEBUG_LOG)
and the Tauri permission-name fix (C2.2).
Gate: G1 (confirmed 2026-11-28): every listener from `Get-NetTCPConnection -State Listen`
appears with the same port, address and PID (IPv4 and IPv6). Inaccessible metadata shows as
partial, never omitted. Discovery runs without admin rights.
Plan approved 2026-11-28: about 1,050 lines in 7 commits, honest estimate 3.5 h (under the
50% stop rule).

- [x] C2.1 data model
- [x] C2.2 listeners
- [x] C2.3 metadata
- [x] C2.4 grouping
- [x] C2.5 robustness
- [x] C2.G gate G1

**G1: PASS** (2026-11-28, unelevated, with `scripts/test-servers.mjs` running; verdict
confirmed by the user). Note: PortSleuth listed 31 sockets and `Get-NetTCPConnection -State
Listen` listed 29. All 29 are in PortSleuth with the same address, port and PID. The 2 extra
(`0.0.0.0:445` PID 4, `0.0.0.0:7680` PID 3568) are real: `Get-NetTCPConnection` shows only their
`::` twins, while `netstat -ano` lists both with the same PIDs, and netstat matches PortSleuth
exactly (31 = 31, nothing missing either way). Why the PowerShell provider skips them is not
known. Other checks: the three test-server sockets present and `available`; every row with a PID
has a status (26 `permission_denied`, 5 `available`); name, parent, start time and path for 5
random PIDs match CIM / Get-Process (start time and path compared where PortSleuth had them);
median scan about 9 ms (BENCHMARKS.md).

Plan (estimates exclude lockfiles and generated graph files):

- **C2.1** (~180): `ListeningSocket`, `ScanResult`, `MetadataStatus`, `ProcessIdentity` and
  `identity_of` (None when pid, startTime or exePath is missing) in `models.rs` and
  `types.ts`; `scan_busy` error kind; shared `fixtures/ipc/scan_result.json` checked byte for
  byte by Rust and by type in TS; `startTime` is RFC 3339 UTC to the second.
- **C2.2a/b** (~230): `PlatformAdapter` trait (`list_listeners`, `process_metadata`), pure
  `scan.rs` core tested with a fake adapter, pure row parsing; Windows `GetExtendedTcpTable`
  (`TCP_TABLE_OWNER_PID_LISTENER`, AF_INET and AF_INET6, sized retry, aligned buffer); one
  failing family gives a warning, not an empty list. Integration test binds 127.0.0.1:0 and
  [::1]:0 and finds its own PID. `scripts/test-servers.mjs` (plain Node, fixed high ports,
  loopback, any, ::1, dual-stack ::, one child process).
- **C2.3** (~200): sysinfo for only the scanned PIDs (`nothing()` + exe + user); SID to name
  via `Users`; pure `classify()`; `permission_denied` only when a
  `PROCESS_QUERY_LIMITED_INFORMATION` probe returns ERROR_ACCESS_DENIED; async
  `scan_listening_ports` on `spawn_blocking` with its permission; security test bans
  command-line, environment, cwd and root reads.
- **C2.4** (~170): pure `groupBindings` (port, PID; null PID never merged; weakest status
  wins) and `summarize`; temporary unstyled results table in `App.tsx` until C4.
- **C2.5** (~150): 1.5 s metadata budget (sockets still returned, `unknown` + warning); one
  scan at a time (`scan_busy`); `durationMs`; vanished PIDs keep their socket;
  `examples/scan_json.rs --bench 20` fills BENCHMARKS.md.
- **C2.G** (~120): `scripts/crosscheck-g1.mjs` diffs (address, port, PID) against two
  `Get-NetTCPConnection` runs around one scan, plus names and paths against `Get-Process`.
  Needs you: rows in `npm run tauri dev` with the test servers, a System or svchost row shown
  as partial, one user name spot-checked against Task Manager.

Risk: sysinfo `Users` may not resolve SYSTEM, LOCAL SERVICE or NETWORK SERVICE; if G1 shows
that, C2.3 adds a `LookupAccountSidW` fallback. Outcome (C2.3): unelevated, those owners cannot
be read at all (DEBUG_LOG), so no fallback; every readable owner SID resolved.

As built, differing from the plan above (per the subchunk briefs): C2.4's file is
`src/lib/grouping.ts` with no temporary App.tsx table; C2.5 uses one 5 s budget for the whole
scan that fails with a `timeout` error (not a metadata-only budget), keeps `scan_busy` for a
timed-out worker that is still running, and moves `durationMs` to C4, where the status bar uses it.

## C3 design

Time: planned 2 h / actual 0.9 h (55 min wall clock, 01:55–02:50 on 2026-11-29, branch created to
PR #6 merged, including waits for user decisions and checks and about 6 min of CI). Under the
planned 2 h, the approved plan's 3 h and the close-out brief's 1.25 h (27% under). C3.3b
(optional table preview) was not built; C3.2 became three commits and C3.4 six.
Plan approved 2026-11-29: C3.1, C3.2a/b, C3.3a, C3.3b (optional), C3.4; honest estimate about
3 h (50% over the planned 2 h, at the stop rule; about 2.6 h without C3.3b). Approved with a
dev-only style nonce in `devCsp` (C3.2a), because Vite injects dev CSS as `<style>` tags that
`style-src 'self'` blocks. Flagged for C6: Radix Dialog pulls in `react-remove-scroll`, which
injects `<style>` tags the production CSP blocks.

- [x] C3.1 brief+shape
- [x] C3.2 tokens
- [x] C3.3 shell
- [x] C3.4 critique 1

## C4 table

Time: planned 3 h / actual 2.3 h (140 min wall clock, 02:55–05:15 on 2026-11-29, branch created to
PR #7 merged, including waits for user checks and about 2 min of CI). Under the planned 3 h and
the approved plan's 3.5 h; 17% over the close-out brief's 2.0 h, under the 50% stop rule. Most of
the extra time: the G: disk saturated by an orphaned cargo build (C4.2) and the minimised-window
auto-refresh investigation and fix (C4.6a). C4.2 became two commits (C4.2a/b) and C4.6 added the
fix commit C4.6a.

- [x] C4.1 scan state
- [x] C4.2 table
- [x] C4.3 search
- [x] C4.4 refresh
- [x] C4.5 states
- [x] C4.6 test pass

Plan approved 2026-11-29: about 1,250 lines in about 10 commits, honest estimate 3.5 h (17% over
the planned 3 h, under the 50% stop rule). Constraints: a reducer, no state library; filtering
never rescans; a failed scan keeps the last results; no overlapping scans; auto-refresh off at
launch, 5 s, paused while hidden or a dialog is open; no row is ever labelled a "dev server".

- **C4.1** (~190): `src/state/useScan.ts`, pure reducer (idle → loading → success | error,
  refreshing with the previous results visible, `lastSuccessfulScanAt`, `lastAttemptAt`) and
  hook (launch scan, a ref blocks overlap, `isScanning`, derived groups and counts); failures,
  `scan_busy` and `timeout` included, keep the results; `App.tsx` switches to the hook. One
  commit per the subchunk brief, so `durationMs` moved to C4.4.
- **C4.2a** (~200): `PortTable.tsx` and `PortRow.tsx` replace `TablePlaceholder.tsx`: handoff
  grid, address chips with "+N" after 4, "Unknown process" plus Partial tag, rows as buttons,
  User column hidden at ≤ 700 px main width (container query).
- **C4.2b** (~150): selection with roving focus, ↑ / ↓, Enter stores the open row (panel is
  C5), selection kept across refreshes. Needs you: rows match `netstat -ano` with
  `scripts/test-servers.mjs`; decide critique #7 (PID / User head spacing).
- **C4.3** (~220, a/b if larger): pure `src/lib/filter.ts` (port, address, name, PID; `:port`
  exact; `user:` and `path:`; quick filters All, Common dev ports with the SPEC §5.3 list,
  Unknown process = no process name), `Toolbar.tsx` (search, filters with counts, count
  label), Ctrl+F and Esc. Test: filtering never calls `scanListeningPorts`.
- **C4.4** (~200): Refresh busy and disabled while scanning, F5; auto-refresh schedules the
  next scan 5 s after the last one finishes and pauses on `document.hidden` or `dialogOpen`
  (false until C6) with "Auto-refresh paused"; age under Last refreshed (minute clock, warn
  after 5 min); `durationMs` added to `ScanResult` (deferred from C2.5; `models.rs`, `scan.rs`,
  `types.ts`, mock fixtures) and shown in the status bar; mock `?fixture=flaky`. Needs you: F5 does not
  reload the WebView, minimising pauses, the switch works.
- **C4.5** (~200): `TableStates.tsx` (10 skeleton rows, empty / no-match / failed-with-no-results
  empty states) and `ErrorBanner.tsx` (failure with results kept, Retry); calm partial note.
- **C4.6** (~120): `docs/TEST_REPORT.md` for SPEC §9 cases 1–6, 9 and 10 (needs you in
  `npm run tauri dev`); 7, 8, 11 and 12 marked "not yet testable (C5/C6)".

Screenshots: Python Playwright is not installed, so `webapp-testing` is replaced by the
built-in browser on `npm run dev`, plus "needs you" checklists for the real window.

## C5 details

Time: planned 1.5 h / actual 1.2 h (74 min wall clock, 05:19–06:33 on 2026-11-29, branch created to
PR #8 merged, including a pause while the G: drive was full, the real-window checks and about 3 min
of CI). Under the planned 1.5 h; 23% over the close-out brief's 1.0 h, under the 50% stop rule.
Five commits instead of three: two fixes found by verification, the start-time wording for denied
processes (from the C5.2 real-window check) and the reused-PID display (from the close review).
The real-window checks were run by Claude Code over WebView2 remote debugging instead of a
needs-you list, at the user's request.

- [x] C5.1 command
- [x] C5.2 panel
- [x] C5.3 edge cases

## C6 terminate

Time: planned 3 h / actual 1.9 h (113 min wall clock, 06:34–08:28 on 2026-11-29, branch created to
PR #9 merged, including waits for the user's decisions and three attempts to start the elevated test
server, and about 4 min of CI). 37% under the planned 3 h; 26% over the close-out brief's 1.5 h,
under the 50% stop rule. Twelve commits instead of the plan's ten: the real-window pass (C6.5)
found two focus bugs and one unprotected case (PortSleuth's WebView2 child), and the first gate
run failed on an elevated process, fixed by refusing processes more privileged than PortSleuth.
Gate: G2 *(proposed)*: only a disposable test process can be terminated, and only after
confirmation. Protected, exited, identity-changed and denied cases each refuse with the right
message. PortSleuth cannot terminate itself. The manual pass is done by the user.

Plan approved 2026-11-29: about 1,550 lines in about 10 commits, honest estimate 3.75 h (25% over
the planned 3 h, under the 50% stop rule). One process handle is held from the identity check
to `TerminateProcess`, so the PID cannot be reused in between; start times are compared at the
scan's one-second precision (sysinfo's own conversion, checked by a test in C6.2b).

- **C6.1** (~190): pure guard with one test per rule. The C6.1 brief fixed its shape:
  `commands/terminate_guard.rs`, `check_termination_allowed(current, expected, self_pid)` with
  `DenyReason` AlreadyExited, SelfProtection, SystemProcess, CriticalProcess, IdentityChanged.
  The details-panel tier (allowed, caution, protected, unverifiable) moves to C6.2c.
- **C6.2a** (~200): `terminate` in the platform adapter, `platform/windows/terminate.rs`,
  Linux stub, new error kinds; fake-adapter tests.
- **C6.2b** (~190): Windows integration tests on child processes the test starts itself
  (terminated, stale start time, stale path, exited, self, denied via a self-locked helper).
- **C6.2c** (~200): `terminate_process(pid, expected)` command, permission and capability,
  `termination` tier on `ProcessDetails`, `api.ts`, mock `?terminate=`; baseline tests (one
  `TerminateProcess` call site, no shell, `runas` or privilege changes).
- **C6.2 as built:** the C6.2 brief asked for one commit covering C6.2a, b and c, with
  `terminate_process` returning `OperationResult` for every outcome (supersedes D1). Not in it,
  moved: the details-panel `termination` tier (C6.3 or C6.4) and the real access-denied test
  (C6.5, `locked_listener`).
- **C6.3** (~200): `TerminateDialog.tsx`: Cancel focused, Esc cancels, Enter never terminates.
- **C6.3 as built:** dialog state lives in App (so auto-refresh already pauses while it is open);
  Terminate… is inert with its reason for a gone port, an exited process, PID 0/4 and an
  unreadable identity. Still for C6.4: the service-process caution callout (needs the backend
  tier) and busy state while terminating.
- **C6.4 as built:** one commit (brief), not C6.4a/b. `OperationResult` gained `outcome` so the
  toast never parses text; useScan gained `rescan` so the refresh after a result is never
  dropped by a running scan. Design review found two majors, both fixed: focus fell to the page
  after a success, and persistent toasts covered the panel footer. Still open: the
  service-process caution callout (needs a backend tier).
- **C6.5 as built:** run by Claude Code over WebView2 remote debugging at the user's request;
  two focus fixes (`d6e46ac`, `03bc38c`). Findings for the user: an unelevated PortSleuth could
  terminate an elevated process of the same user (no elevation used), so the real
  access-denied toast is unexercised; PortSleuth's WebView2 child is not protected.
- **C6.4a** (~200): `useTerminate.ts` and `Toaster.tsx`. **C6.4b** (~180): wiring in App and
  the details panel, rescan after the outcome, auto-refresh, F5 and arrows paused in the dialog.
- **C6.5** (~110): manual pass (needs you) with `examples/locked_listener.rs` for the denied case.
- **C6.G** (~40): gate G2, a table of every rule against its test.

- [x] C6.1 guard
- [x] C6.2 command
- [x] C6.3 dialog
- [x] C6.4 wiring
- [x] C6.5 manual pass
- [x] C6.G gate G2: **G2: PASS** (2026-11-29, re-run after `54638a6`). E1b: the elevated
  server (token elevated) was refused as more privileged, with no UAC prompt, and kept running;
  PortSleuth's token was not elevated. Re-run evidence: 7 DenyReasons (now including
  MorePrivileged and PrivilegeUnknown) all asserted, `cargo test terminate` 43 of 43, the
  identity-mismatch integration tests leave the child alive; `invoke` only in `src/lib/api.ts`;
  `terminate_process` reached only from the dialog's `onConfirm`; no shell or Tauri plugin; no
  `Command` in non-test termination code; one `TerminateProcess` call site after the guard; no
  retry, elevation or bulk path; security baseline 9 of 9; C6.5 rows all Pass after fixes (8c,
  11b, 12b fixed, E1b). Not rechecked in the window after `54638a6`: an unelevated terminate
  (covered by the real-process integration test, which passed five runs).
  - First run, kept for the record: **G2: FAIL** (2026-11-29): C6.5 test E1 is Fail. An elevated test server
  was terminated by the unelevated app (tokens read: app not elevated, server elevated; no UAC
  prompt, no elevation used); the expected permission message did not appear. Not a code
  defect found so far; resolving it needs a user decision (see DEBUG_LOG). Every other check
  passed, with evidence:
  - DenyReason tests: all 5 variants asserted in guard and orchestration tests; `cargo test
    terminate` 36 of 36, including `a_wrong_start_time_is_refused_and_the_child_keeps_running`
    and `a_wrong_path_is_refused_and_the_child_keeps_running` (child asserted alive).
  - `invoke`: every call and the only import of `@tauri-apps/api/core` are in
    `src/lib/api.ts` (`git grep "invoke("` matches only a comment, since calls are written
    `invoke<T>(`; the wider search was used).
  - One UI path: `graph:query src/lib/api.ts` lists `terminate_process`; its only caller is
    `useTerminate.confirm` (`useTerminate.ts:45`), whose only caller is the dialog's
    `onConfirm` (`App.tsx:263`).
  - No shell or Tauri plugin in Cargo.toml, package.json, capabilities or tauri.conf.json (only
    dev tooling `@vitejs/plugin-react`, `eslint-plugin-react-hooks`); no `Command` in the three
    termination files (the only `std::process::Command` spawns test children in
    `#[cfg(all(test, windows))] mod terminate_tests`); security baseline 9 of 9.
  - One `TerminateProcess` call site (`windows/terminate.rs:70`), reached only after the guard
    passes on the same handle; the denied path never terminates; no retry loop; no elevation
    API; single PID per command and per confirm.
  - C6.5: 7, P1, C1, 8c, 11b, 12a Pass; focus failures in 8a, 8b, 11a fixed (`d6e46ac`,
    `03bc38c`) and rechecked; 12b finding fixed (`0d9c13e`); **E1 Fail**.

## C7 hardening

Time: planned 2 h / actual 1.4 h (82 min wall clock, 08:30–09:52 on 2026-11-29, branch created to
PR #10 merged, including waits for the user's briefs and decisions). 32% under the planned 2 h and
the approved plan's 2.9 h; 36% over the close-out brief's 1.0 h, under the 50% stop rule. Eleven
commits instead of the plan's 6–7: C7.1 split a/b/c by size, C7.2 by area (a–d), and C7.2e from
the screen-reader pass the user asked Claude Code to run instead of a needs-you list. PR #10 was
merged with `gh pr merge --auto`, which merged at once because `main` has no required checks:
the PR's own CI run was still running; the branch-push run on the same head commit had passed.

Plan approved 2026-11-29 with D1–D5 as recommended: about 1,300 lines in 6–7 commits, honest
estimate 2.9 h (45% over the planned 2 h, under the 50% stop rule). D1 titles and next steps in
`src/lib/errors.ts`, Rust keeps the message; D2 `axe-core` as a devDependency (dev and debug-port
runs only); D3 rendered checks on dark, contrast test on both token sets; D4 release build with a
local debug port only for measurement runs; D5 no RTL or translation (English only).

- **C7.1** (~330): plain-language messages in Rust with the OS code moved to a `detail` field;
  `errors.ts` (title, next step per kind and place); a collapsed Details disclosure; harden pass
  with a `?fixture=edge` mock fixture.
- **C7.2** (~300): token contrast test, `/impeccable audit` and axe, keyboard and screen-reader
  fixes; needs you: a Narrator pass.
- **C7.3** (~350): launch, filter, idle-CPU and memory measurements in `BENCHMARKS.md`, a
  250-row large fixture, fixes only where the numbers call for them.
- **C7.4** (~200): every purpose re-read, edges checked against real imports, generator tests.
- **C7.1 as built:** three commits instead of one (about 1,050 lines without graph files, over
  the ~200 guide): C7.1a Rust messages and `detail`, C7.1b UI wording and Details, C7.1c harden.
  The harden pass with `?fixture=edge` at 960x600 found three overflow bugs, all fixed: a long
  process name widened the terminate dialog past the window (title and Terminate button
  clipped); seven addresses hid the row's "+3" entirely; a long IPv6 address squeezed the
  panel's scope labels to three lines.
- **C7.2 as built:** four commits by area (C7.2a contrast, b keyboard, c ARIA, d reduced motion
  and the real-window audit). axe-core 4.14.0 ran in the browser mock (8 states) and in the real
  WebView2 window over a local debug port (table, panel, dialog; real scan data, colour on);
  `impeccable detect --cdp` found nothing. Found and fixed: light status colours under 4.5:1 on
  their tints; focus fell to the page after dismissing a toast; filter buttons named "All6"; an
  empty rowgroup when the table has no rows; the status bar announced every auto-refresh; the
  panel's scrolling body unreachable by keyboard when Copy is disabled (real window only).
  The screen-reader pass was then run by Claude Code at the UI Automation layer instead of a
  needs-you Narrator list (user request): three more fixes in C7.2e (the row count announced on
  every auto-refresh scan, the panel opening silently, Cancel read as "Cancel Esc"); all six
  checks pass. Narrator's own speech was not captured.
- **C7.3 as built:** one commit; every budget met, so nothing was optimised (grouping, sorting
  and filtering were already memoised; no virtualisation). Scan median 8.6 ms release, launch to
  first rows 429 ms median in the debug build, 250-row filter 12.6 ms median in the development
  build, idle CPU 0.36 % of one core, memory flat after warm-up. Measured by Claude Code with
  `scripts/bench-window.mjs`, not by the user. `?fixture=large` is now 250 rows (500 sockets).
- **C7.4 as built:** all 140 purposes re-read against their files (four parallel readers, each
  claim spot-checked): 22 stale or vague purposes corrected. The builder missed seven kinds of
  edge (?query imports, CSS @import, HTML script, super::, lib-crate-name paths, module
  re-exports, include_str!); fixed with an in-memory fixture test (`tools/repo_graph/lib.test.mjs`,
  now in `npm run test`). Edges 216 → 238, no unresolved edges, commands unchanged.

- [x] C7.1 errors
- [x] C7.2 accessibility
- [x] C7.3 performance
- [x] C7.4 graph audit

## C8 polish

Time: planned 2 h / actual 1.55 h (93 min wall clock, 09:55–11:28 on 2026-11-29, branch created to
PR #11 merged, including waits for the user's decisions and about 3 min of CI). 23% under the
planned 2 h and 35% under the approved plan's 2.4 h; 55% over the close-out brief's 1.0 h, past
the 50% stop rule (found only at close; no cuts were proposed mid-chunk). C8.5, added mid-chunk at
the user's request, took about 13 min (10:37–10:50); without it C8 took about 1.33 h, 33% over the
brief's 1.0 h. Most of the time: the two isolated critique assessments (about 15 min) and the
real-window checks for C8.1 and C8.5. Seventeen commits instead of the
plan's ten: C8.1 a–f, C8.2 a–c, C8.4 a–b and the C8.5 pair plus its doc fix. PR #11 was merged only
after its own CI run passed (both runs green, 2m41s and 2m42s).

Plan approved 2026-11-29 with D1–D4 as recommended: about 750 lines in about 10 commits, honest
estimate 2.4 h (20% over the planned 2 h, under the 50% stop rule). D1 build the theme control:
System / Dark / Light, Dark stays the default, choice kept in `localStorage`, the native title bar
keeps following the OS (no new Tauri permission); D2 align the mark, stats, column heads and status
dot on one 16 px left edge (critique #10, changes handoff values); D3 screenshots from the browser
mock only, never the real window (public repo); D4 top 5 critique fixes, polish only, one commit
each, the rest deferred with a reason in `CRITIQUE-2.md`.

- **C8.1** (~170 docs + ~150): dual-agent critique of all 9 states at 960×600 and 1920×1080
  (light forced for inspection), re-score against round 1's 17/28, round-1 leftovers (#8, the
  125% half-pixel edges, question 3); mock-only `?hold=scan` to capture loading; fixes C8.1a–e.
- **C8.2** (~180, a/b): a table, summary strip and edges (16 px edge, column rhythm, Last
  refreshed weight, 960 truncation, 1920 stretch); b details panel grid, spacing, path wrapping.
- **C8.3** (~200): `useTheme.ts` (+ test, follows `prefers-color-scheme` on System),
  `ThemeControl.tsx` in the top bar, `data-theme` set in `main.tsx` before first render; all 9
  states re-checked in light.
- **C8.4** (~200 + images): polish and `impeccable detect` (code and mock URLs); screenshots of the
  9 states at 1200×760, dark and light, in `docs/screenshots/` (`impeccable shot` if it writes
  files, otherwise a dependency-free `scripts/shots.mjs` over headless Edge); 125% scaling and
  theme checks in the real window; DESIGN.md status refreshed.

- **C8.1 as built:** seven commits (C8.1a–f plus this record). Dual-agent critique of all nine
  states in the mock and the real window: 28/40 (Good) against round 1's 17/28 on the shell;
  detector 0 findings in code and the real window, one false positive (`pulsing-dot` while
  scanning). Fixed: ↓ / Enter from the search to the results (P1), a visible hint beside an inert
  Terminate… (2.3:1 before), self-contradicting still-exiting and failed toasts, address chips cut
  mid-value, repeated limitations. The needs-you step ("anything generic or off?") was handed back
  to Claude Code by the user; it judged the amber Partial wall on real data the one adjustment to
  make (C8.1f). Deferred with reasons in `design/CRITIQUE-2.md`: the backend termination tier
  (P1, not polish: Terminate… is offered for PortSleuth's WebView2 child, which the guard always
  refuses; since done as C8.5), the 1920 stretch and left edges (C8.2), the blast-radius line, the permission note
  (C4.5 decision), handoff toast titles. Mock-only `?hold=scan` added to capture state 1.

- [x] C8.1 critique 2
- **C8.2 as built:** three commits by area, measured in the browser mock at 960x600 and
  1920x1080 (type and layout detector scans: no findings). C8.2a table: Port right-aligned like
  PID in a 56 px column; Address, Process and User capped (280 / 480 / 240 px) with the chevron
  column taking the rest, so at 1920 the process starts at x 384 (was 663) and the PID ends at
  952 (was about 1373). C8.2b summary strip: the refresh age in Inter 400 secondary text so the
  counts lead; one 16 px left edge for the bars (D2) and inset dividers, so bar contents sit on
  whole pixels (Refresh y 8, was 7.5). C8.2c details panel: field labels use the label role
  (11.5/500, were 11/400), the process name the handoff's 14/600 (was 12), and long values wrap
  after separators instead of mid-token. Not checked at real 125% scaling.

- [x] C8.2 type+layout
- **C8.3 as built:** one commit. The user chose to add the theme control and to default to
  System (the brief's choice; D1 and SPEC section 6 said dark by default, so this is a user
  decision over the spec, recorded below). `useTheme` keeps the choice in localStorage behind
  try/catch (System when storage fails or holds anything else) and follows
  `prefers-color-scheme` live on System; `main.tsx` applies it before the first render, and a
  CSS fallback gives a light-OS page the light ground before any script runs. axe in the
  browser mock with the OS emulated light: 0 violations in all nine states (loading, results,
  empty, no match, partial panel, failure with and without kept results, dialog with the
  caution callout, success and denied toasts); no token values changed. Not checked in the real
  window; the native title bar follows Windows, not the in-app choice.

- [x] C8.3 theme (optional)
- **C8.4 as built:** three commits. Polish pass over every state in the browser mock (960x600
  and 1920x1080, dark and light): C8.4a ends a cut search placeholder with "…", C8.4b tints the
  dark shadows. The vendored `impeccable detect` (not `npx`, which would download a package)
  found `overused-font` on `src/` (Inter, kept by the C3.2 decision) and, in URL scans,
  `flat-type-hierarchy` (advisory) and `pulsing-dot` (false positive while scanning), all
  justified in `design/CRITIQUE-2.md`. Six screenshots of the mock in `docs/screenshots/`,
  captured by Claude Code with headless Edge over the DevTools protocol from a scratch script
  (the user's choice; Python Playwright is not installed).

- [x] C8.4 final polish+screenshots
- [x] C8.5 termination tier (critique 2 finding 6)

- **C8.5 as built** (added at the user's request, not in the approved plan; two commits, a Rust
  and b UI): `ProcessDetails.termination` from a pure `termination_tier` that reuses the guard's
  rules on a read-only snapshot (query-only handle, no terminate right) plus the user, and a
  caution tier for service accounts or the Windows directory (Resolution 6). The panel's hint
  now follows it: PortSleuth's WebView2 child reads "PortSleuth started this process", denied
  processes such as svchost and lsass "Windows won't let PortSleuth read this process", and a
  caution process gets the dialog's service warning. The guard still runs again on a held
  handle before any terminate. Checked in the real window (read-only, no dialog opened) for
  node.exe, the WebView2 child, svchost, lsass and System.

## C9 release

Time: planned 2 h / actual 1.7 h (103 min wall clock, 11:32–13:15 on 2026-11-29, branch created to
the chunk close, including the merge, rebuild, tag, release and the SmartScreen check)
Gate: G3 *(approved)*: every item in the definition of done (`docs/SPEC.md` §9) is met
on Windows 11 x64 (Windows 10 listed as unverified). The installer installs, launches and
uninstalls cleanly. The test report separates what was tested from what is unverified.

- [x] C9.1 installer
- **C9.1 as built:** `npm run tauri build` makes an unsigned per-user NSIS installer and an MSI
  (sizes in `docs/BENCHMARKS.md`); icons from the app mark. The release exe enforces the strict
  CSP and has no mock or token preview. Installed with the NSIS installer and walked through by
  Claude Code instead of a needs-you list (user's choice); results in `docs/TEST_REPORT.md`.
- [x] C9.2 README
- **C9.2 as built:** `README.md` with every section of the brief. Two deviations, both to stay
  factual: Windows 10 is "expected to work; not tested yet" (gate G3 decision) instead of
  "tested", and the SmartScreen note says "may warn" without quoting its wording, which is only
  seen on a downloaded copy (after C9.4). The licence section came with C9.2a.
- [x] C9.2a licence and notices
- **C9.2a as built** (added at the user's request after C9.2): `LICENSE` (MIT, "PortSleuth
  contributors"), `THIRD_PARTY_NOTICES.md` (both fonts under OFL 1.1 with its full text, and
  the direct npm and Rust dependencies with their licences), `license = MIT` in `package.json`
  and `Cargo.toml`, and a README licence section.
- [x] C9.3 test report
- **C9.3 as built:** final summary at the top of `docs/TEST_REPORT.md`: all 12 SPEC §9 tests
  and all 11 definition-of-done items Tested-Pass (Windows 11 only), 15 items under "Remains
  unverified". The final checks (F1–F6) ran on the installed build by Claude Code at the user's
  request. Finding F3: PortSleuth's WebView2 processes connect to remote HTTPS addresses on
  their own, which contradicted the README's privacy wording; fixed in part by `f1abe02`
  (WebView2 background networking off, README corrected), one launch connection remains.
- [x] C9.G gate G3: **G3: PASS, with known limitation F3** (2026-11-29, user decision "Accept,
  keep switches" after a further investigation, `9437059`). Every item below passes except "No
  network call", which is accepted: PortSleuth's own code makes no network call, but
  Microsoft's WebView2 opens one HTTPS connection at launch from its browser process, outside
  Chromium's network stack, probably its required diagnostic data (not confirmed); Microsoft
  documents no app-level control. The Chromium switches from `f1abe02` stay, as best-effort:
  they stop the later connection today but are not supported by Microsoft for production. The
  README states both. The evidence table is from the run below.
  - First verdict, kept for the record: **G3: FAIL** (2026-11-29, `5b7b041`): one network
    connection at launch, made by Microsoft's WebView2 runtime inside PortSleuth's process tree
    (finding F3); every other item passed.

  Gate run on the rebuilt release (`f1abe02`), Windows 11 x64, unelevated, by Claude Code:
  installer installed silently, app started from its Start-menu shortcut and driven over a
  127.0.0.1 debug port with real input events; test servers started and stopped by Claude Code;
  nothing terminated in this run.

  | Item | Result | Evidence |
  |---|---|---|
  | Launches on Windows from the installed build | Pass | NSIS install (1,551,228 bytes) exit 0, no `consent.exe`; Start-menu launch, 20 rows. Windows 10 not tested (approved wording) |
  | Lists listening TCP ports (G1 PASS) | Pass | G1 cross-check against `netstat` (C2.G); 20 rows in the gate run; TEST_REPORT 1a, I5, F1 |
  | Associates PIDs where permitted | Pass | PIDs match `netstat` (1a); System and svchost keep their PIDs (F2) |
  | Names and available metadata; "Unavailable" where blocked | Pass | PID 4 panel in the gate run: User and Started "Unavailable · access denied", Metadata "Partial · access denied", a limitation line per field; svchost (F2) |
  | Search | Pass | `3001` → one row, Esc → all rows on the installed build (F3); 6a–6c |
  | Quick filters | Pass | Common dev ports: 3 rows (3000, 5173, 8080), all in the list; Unknown process: 0 rows, count 0; All: 20 rows again |
  | Refresh | Pass | F5 sent one `scan_listening_ports` request (IPC traffic watched over the debug port) |
  | Auto-refresh | Pass | Switch on: scans 5,029 and 5,034 ms apart; switch off: no scan in 7 s. Pause while minimised: X3 (dev build) |
  | Refresh failure keeps data | Pass, mock and automated only | Reducer test "error after success keeps data" and the App banner-over-kept-results test; browser mock (C4.4, C4.5). A real backend failure was never forced |
  | Details panel shows every field or a limitation | Pass | I6 (all fields), F2 and the gate run (each missing field with its reason) |
  | Termination: confirmation, identity re-check, protected refusal, results, refresh (G2 PASS) | Pass | G2 (C6.G); C1, 8b, 8c, 11a, 11b, E1b, 12a; F4 on the installed build |
  | No paid API, account, cloud service or telemetry | Pass | Nothing to sign up for; no plugins; IPC the only `connect-src` (security baseline) |
  | No network call | **Fail, accepted as known limitation F3** | `git grep -nE 'fetch\(\|https?://\|XMLHttpRequest\|WebSocket\|sendBeacon\|EventSource' -- src` (tests excluded): no hits. `src-tauri` hits are not network code: two comment URLs in `Cargo.toml`, the SVG namespace in `app-mark.svg`, `fetch_table` (reads the Windows TCP table) in `platform/windows/mod.rs`, the schema URL, `devUrl` and the two CSP strings in `tauri.conf.json`, and the CSP assertion in `security_baseline.rs`. No network crate. But WebView2 opens one HTTPS connection at launch (TEST_REPORT F5b) |
  | README: installation, permissions, limitations, platforms | Pass | Sections Install, Permissions, Known limitations (with the WebView2 connection), Supported platforms |
  | Benchmarks within budget | Pass | Installed release: first rows in median 409 ms (min 397, max 448, 10 runs; budget 1.5 s). Scan median 8.6 ms, idle CPU 0.03 %, flat memory (C7.3) |
  | `npm run verify` green | Pass | 387 frontend tests, 111 Rust tests, `check:no-mock` OK, `graph:check` OK |
  | CI green on main | Pass | `main` at `3bf380c`: success; `chunk/C9-release` at `f1abe02`: success |
  | Installs, launches and uninstalls cleanly (gate text) | Pass | Silent uninstall exit 0, no `consent.exe`; program, shortcut, uninstall and Run entries removed. Kept by design: the install-path key and WebView2 app data, which the generated `installer.nsi` deletes only when "delete app data" is ticked in the interactive uninstall |
- [x] C9.4 release: project marked complete and final report sent. The PR, merge, rebuild from
  `main`, `v0.1.0` tag and GitHub release run only after the user replies "release"; the release
  URL is recorded afterwards in a `docs(progress)` commit on `main`.
- **Released** 2026-11-29 after the user's "release": PR #12 merged as `03afd29`
  (`merge(C9): release v0.1.0`, CI green); installers rebuilt from `03afd29` (release exe
  re-checked: rows, strict CSP, no mock, no token preview); annotated tag `v0.1.0` on
  `03afd29`; GitHub release https://github.com/asparagusD/portsleuth/releases/tag/v0.1.0
  (Latest, not a pre-release) with `PortSleuth_0.1.0_x64-setup.exe` (1,551,234 bytes, SHA-256
  `2d226bf1…eea07b`), `PortSleuth_0.1.0_x64_en-US.msi` (2,211,840 bytes, `da7b8fa2…140295`)
  and `SHA256SUMS.txt`; GitHub's asset digests match. SmartScreen on a downloaded copy, checked
  afterwards: no warning appeared in two runs (TEST_REPORT R1, R2); README wording adjusted.

## Project status: PortSleuth v0.1.0 complete

All chunks C0–C9 are done and gates G1, G2 and G3 passed (G3 with known limitation F3). Built
for Windows 11 x64; Windows 10 and Linux are not verified. What was tested, and where, is in
`docs/TEST_REPORT.md`.

| Chunk | Planned (h) | Actual (h) |
|---|---|---|
| C0 foundation | 1 | 0.6 |
| CD1 design handoff | 0.5 | not recorded |
| C1 scaffold | 2 | 2.9 |
| C2 discovery | 3 | 3.0 |
| C3 design | 2 | 0.9 |
| C4 table | 3 | 2.3 |
| C5 details | 1.5 | 1.2 |
| C6 terminate | 3 | 1.9 |
| C7 hardening | 2 | 1.4 |
| C8 polish | 2 | 1.55 |
| C9 release | 2 | 1.7 |
| **Total** | **22** | **17.45** (CD1 not counted) |

Against the 13.5 h overall budget given by the user at C9.4: 17.45 h, 3.95 h (29 %) over. The
per-chunk estimates above sum to 22 h, so the chunks came in 4.55 h (21 %) under their own plan.
Wall clock from the first commit (17:51 on 2026-11-28) to the chunk close (13:15 on
2026-11-29): about 19.4 h, including breaks and waits for decisions.

## Decisions

Defaults from the C0 opener:

| Decision | Value | Status |
|---|---|---|
| Target OS | Windows 10/11 x64 first; Linux later behind the platform adapter; no macOS | kept |
| Socket discovery | Windows IP Helper API through a maintained crate; PowerShell only to cross-check during verification | kept |
| Process metadata | `sysinfo` crate | kept |
| Termination | `TerminateProcess`, no auto-escalation | kept |
| Auto-refresh | Off by default; 5 s when on | kept |
| Theme | Dark by default | **changed**: System by default with a System / Dark / Light control, by user decision on 2026-11-29 (C8.3); supersedes D1's "Dark stays the default" |
| Fonts | Bundled locally | kept |
| Installer | Unsigned NSIS | kept |
| GitHub repo | "portsleuth", private | **changed**: public (`asparagusD/portsleuth`), by user decision on 2026-11-28 |

Made during C0:

| Decision | Value | Where |
|---|---|---|
| Taste skill | v1 with numeric dials, pinned to `9da1763`, instead of tasteskill 2.5.1 (39 MB marketing-site kit, no dials) | C0.2 |
| Browser screenshot skill | Anthropic `webapp-testing` installed (needs Python Playwright) | C0.2 |
| Package manager | npm (pnpm is not installed) | C0.3 |
| Protected processes | PortSleuth, PID 0/4, csrss/wininit/winlogon/services/lsass/smss in System32 | C0.4 (CLAUDE.md constraint 3) |
| Process identity | pid + startTime + exePath, re-checked right before terminating | C0.4 |
| Binding groups | Sockets sharing (port, PID) shown as one row; each socket listed in details | C0.4 |
| Metadata status | `available` / `partial` / `permission_denied` / `unknown`, as defined in CLAUDE.md | C0.4 |
| Impeccable limits | Reports off; no `hooks on`, `live` or doctor auto-fixes; ignore telemetry, RUM and CDN advice | C0.4 |

Made during CD1 (details in `design/HANDOFF_SUMMARY.md`, Resolutions):

| Decision | Value | Where |
|---|---|---|
| Auto-refresh | Off at launch, not persisted; age shown under Last refreshed (warn after 5 min); pauses while the dialog is open or the window is hidden | CD1.3 |
| Missing fields | "Unavailable · <reason>" when unreadable; "None" when read and empty | CD1.3 |
| Icons | `lucide-react` 14 px, stroke 1.5 with `absoluteStrokeWidth`, mapped glyph by glyph; app mark stays custom | CD1.3 |
| Fonts | `@fontsource-variable/inter` and `@fontsource-variable/jetbrains-mono`, Latin subset; OFL texts in notices | CD1.3 |
| Process description | From the exe's version resource (FileDescription, CompanyName) plus a context line from scan data; no hand-written prose | CD1.3 |
| Terminate tiers | Protected (CLAUDE.md list) and unverifiable (no exePath) disabled; service accounts or Windows dir get an extra dialog warning | CD1.3 |
| Search | Port, address, name, PID; `:port` exact; `user:` and `path:` prefixes | CD1.3 |

Made at the start of C2 (approved 2026-11-28):

| Decision | Value | Where |
|---|---|---|
| Socket API | Microsoft `windows` 0.62.2 (`GetExtendedTcpTable`), already in the tree via Tauri; no wrapper crate (`netstat2` last released 2025-08, `listeners` adds its own process lookup) | C2.2 |
| Metadata crate | `sysinfo` 0.40.3 (0.40.4 is under 14 days old), MIT, `default-features = false`, features `system` and `user` | C2.3 |
| `permission_denied` | Set only when a `PROCESS_QUERY_LIMITED_INFORMATION` probe returns ERROR_ACCESS_DENIED; sysinfo gives no reason for a missing field | C2.3 |
| SPEC §7 additions | `ScanResult.durationMs`; `scan_busy` error kind | C2.1, C2.5 |
| SPEC §8 layout | Cross-platform `scan.rs` core and a `platform/windows/` folder instead of one `windows.rs` | C2.2 |

Made during C3 (confirmed by the user 2026-11-29):

| Decision | Value | Where |
|---|---|---|
| Fonts | Inter + JetBrains Mono kept from the handoff over the taste skill's Inter ban | C3.2 |
| Colour format | Handoff hex converted to OKLCH, values unchanged | C3.2a |
| Dev CSS under CSP | Fixed `style-src` nonce in `devCsp` only, set by `vite serve` | C3.2a |
| Dialog and toasts | Native `<dialog>` and an in-house toast instead of Radix Dialog and sonner, which inject `<style>` tags the production CSP blocks | C3.2b |

Made at the start of C4 (approved 2026-11-29):

| Decision | Value | Where |
|---|---|---|
| Count label | Counts rows (binding groups); says "ports" only when rows equal unique ports, otherwise "rows" | C4.3 |
| Partial-metadata note | Quiet tertiary note without the amber triangle ("calm by default"; critique #9) | C4.5 |
| Status bar platform | "Windows" until the backend reports the build; no invented "Windows 11 · x64" | C4.4 |
| Search placeholder | "Search port, process, PID or address" (Resolution 7 over the screen notes) | C4.3 |
| Refresh age position | Under Last refreshed (Resolution 1 over the handoff CSS) | C4.4 |
| Sorting | Sortable headers with `aria-sort` (C4.2 brief, replacing SHAPE.md's "none in the MVP"); default port then PID, missing values last, ties keep port then PID | C4.2 |
| Missing user or PID in a row | "Unavailable" in tertiary text with the reason in a title (DESIGN.md rule 7, replacing the handoff's "—") | C4.2 |
| PID / User gap (critique #7) | 24 px gap before the User column instead of the handoff's 16 px, approved by the user 2026-11-29 | C4.3 |
| Last refreshed | Live relative age as the value ("2 min ago"), exact date and time in a tooltip, warn after 5 min, by the C4.4 brief; replaces Resolution 1's clock with the age under it and answers critique question 2 | C4.4 |
| Refresh progress | Button stays focusable but inert (`aria-disabled`, `aria-busy`) with an accent, pulsing icon; the table stays visible | C4.4 |
| State copy | Handoff copy kept where factual; the scan-failed text shows the backend's own message instead of the handoff's guessed cause ("Windows didn't return the TCP listener table"); no-match names the active search or filter | C4.5 |
| Status-bar warnings | `ScanResult.warnings` word for word, quiet tertiary text without the triangle (D2), cut to one line with the full text on hover; it gives way before the scan status | C4.5 |

Made at the start of C6 (approved 2026-11-29):

| Decision | Value | Where |
|---|---|---|
| Terminate result (D1) | ~~Refusals as new AppError kinds~~ Superseded by the C6.2 brief: every outcome is an `OperationResult` (`success` plus the message); AppError only for an internal or bridge failure | C6.2 |
| Success toast (D2) | SHAPE title, termination-safety body; "Port P is free" only when the rescan no longer lists P | C6.4 |
| Wait for exit (D3) | Up to 2 s after `TerminateProcess`; if still running, "Terminate requested; still exiting", no retry | C6.2a |
| Access denied (D4) | Explanation only, no "relaunch as admin" control | C6.4 |
| Operation outcome | `OperationResult.outcome` (terminated, still_exiting, access_denied, already_exited, identity_changed, protected, failed) added to SPEC §7's `{ success, message }`; `success` only for a confirmed exit | C6.4 |
| Toasts | Newest on top, at most 3; success leaves after 5 s, others stay until dismissed; bottom right, beside the panel while it is open; body is the backend message plus whether the list refreshed | C6.4 |
| Unverifiable hint | "Can't verify this process's identity, so PortSleuth won't terminate it." (C6.4 brief, replacing Resolution 6's wording); PID 0/4 keep the protected hint | C6.4 |
| More privileged processes | Also refused: a process at a higher Windows integrity level than PortSleuth (elevated while PortSleuth is not, or SYSTEM), or one whose level cannot be compared; checked after the identity, shown as a protected process. Windows itself allowed the unelevated app to end an elevated process (C6.5 E1); user decision 2026-11-29 at gate G2 | C6.G |
| Processes PortSleuth started | Also protected: the guard refuses a process whose ancestor chain (parents that started before their child, at most 32) contains PortSleuth's PID, e.g. its WebView2 child; message "PortSleuth cannot terminate itself or a process it started." (finding F2, user decision 2026-11-29) | C6.5 |
| Critical-process path | Any drive's `\Windows\System32` and its subfolders, case-insensitive: the pure guard has no %SystemRoot%, so it refuses more than `C:\Windows\System32`, never less | C6.1 |

Made during C7:

| Decision | Value | Where |
|---|---|---|
| Error detail (SPEC §7 addition) | `AppError` and `OperationResult` gain an optional `detail`: the raw OS call, text and code (or a worker's panic text). Messages never contain an OS code; the UI shows `detail` only under a collapsed Details | C7.1a |
| Error wording | Rust message = what happened and why, when known; `errors.ts` adds the title and the next step by kind and place (scan, details, terminate); no guessed causes. Catalogue in `docs/ERRORS.md` | C7.1b |
| Unknown terminate result | A terminate whose worker crashed is "Terminate result unknown", not "did not end": it may have run. A bridge failure keeps "did not end", since the command never ran | C7.1b |
| Status-bar failure | The error's short title only (e.g. "The scan took too long"), never truncated before the warnings; title and message on hover | C7.1b |
| Light status colours | `--ok`, `--warn`, `--denied`, `--error`/`--danger` in the light theme 2 to 4 points darker in OKLCH lightness (warn chroma 0.098, in gamut), so each tag passes 4.5:1 on its 14% tint over bg, white and the selected row; the dark theme already passed every pair. `design/HANDOFF_SUMMARY.md` keeps the handoff's values as a record | C7.2a |

Made during C8:

| Decision | Value | Where |
|---|---|---|
| Inert Terminate… reason | Always-visible hint beside the button (handoff `.ps-details__hint`), also its `aria-describedby`; "Asks for confirmation first." when it is active; the hover tooltip is gone | C8.1b |
| Toast after a rescan | For still-exiting and failed results, the backend's closing "Refresh to …" sentence is replaced by what the rescan shows for the PID; kept when the rescan failed. Rust messages unchanged | C8.1c |
| Partial tag in table rows | Neutral outline badge instead of the warn tint (handoff value changed); the details panel keeps the status colour. Decided by Claude Code in C8.1's needs-you step, which the user delegated ("verify instead of me") | C8.1f |
| Service-process callout | "This is a Windows or service process. Other programs may depend on it." in the denied tint; Resolution 6's "Windows will probably refuse without administrator rights" is left out as a guess (the guard already refuses more privileged processes) | C8.5b |
| Table numeric columns | Port right-aligned like PID, in a 56 px column (52 narrow); Address, Process and User capped at 280 / 480 / 240 px, the chevron column takes the rest (handoff grid changed) | C8.2a |
| Bar dividers and edge | Top and status bars use inset 1 px lines instead of borders, so their 44 / 28 px are all content; every left edge at 16 px (D2) | C8.2b |
| Refresh age type | The age is words, so Inter 400 in secondary text (warn when stale), not 16 px mono 500 | C8.2b |
| Panel type roles | Field labels in the label role (11.5/500); process name 14/20 at 600 (handoff .ps-procname); long values break after `.`, `:` and `\` | C8.2c |
| Theme control | System / Dark / Light radio group in the top bar; System at first launch (user decision, over SPEC section 6 and D1's dark default); choice in localStorage `portsleuth.theme`; System follows Windows live; the native title bar is left to Windows (no new Tauri permission) | C8.3 |

Made at the start of C9 (approved 2026-11-29):

| Decision | Value | Where |
|---|---|---|
| Licence | MIT | C9.2a |
| WebView2 install mode | Tauri default `downloadBootstrapper`: the installer fetches WebView2 from Microsoft only when it is missing; stated in the README. The app itself makes no network calls | C9.1 |
| Gate G3 platform | Windows 11 x64 verified; Windows 10 listed as unverified instead of claimed | C9.G |
| Release type | Normal "Latest" release, unsigned build stated at the top of the notes | C9.4 |
| WebView2 network (finding F3) | Window `additionalBrowserArgs` turns off background networking, component updates, domain reliability and pings (wry's default `--disable-features` kept); README states the one launch connection WebView2 still makes. User decision 2026-11-29. At gate G3 the launch connection was accepted as known limitation F3 and the switches kept although Microsoft does not support browser flags in production (README says they are best-effort) | C9.3 fix, C9.G |
| Installers | NSIS per user (no UAC) is the release installer; MSI also built when it builds cleanly (C9.1 brief). Placeholder template icons replaced by the app mark; macOS and Store icons dropped | C9.1 |

Open (decide when the chunk starts):

- ~~C2.2: IP Helper access through Microsoft's `windows` crate (`GetExtendedTcpTable`, proposed)
  or a wrapper crate.~~ Decided at C2 start: `windows` crate.
- ~~C4.4: pause auto-refresh while the details panel or terminate dialog is open.~~ Decided
  in CD1.3: dialog and hidden window only.
- ~~C6: on access denied, explanation only, with no "relaunch as admin" control (proposed).~~
  Decided at C6 start (D4).
