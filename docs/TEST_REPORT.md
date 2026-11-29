# Test report

Results of the manual and automated test passes against `docs/SPEC.md` §9. Each row records
what was observed, not what was intended. The final summary below rolls every SPEC §9 manual
test and every definition-of-done item up from the passes that follow it; row IDs (1a, C1, I5,
F2 …) point to those passes.

## Final summary (C9.3)

- **Platform:** Windows 11 x64 only, PortSleuth unelevated. Windows 10 was not tested.
- **Statuses:** *Tested-Pass*, *Tested-Fail* or *Not tested*, for the test as SPEC §9 words it.
  The "Where" column says which build showed it:
  - *installed*: the release build installed with the NSIS installer (C9.1, C9.3);
  - *dev build*: `npm run tauri dev`, the real Rust backend in a WebView2 window;
  - *backend*: `src-tauri/examples/scan_json.rs`, the same scan as the app, compared with
    `netstat -ano`;
  - *browser mock*: `npm run dev` with sample data, no real backend;
  - *automated*: `npm run verify` (387 Vitest tests, 110 Rust tests on the C9.2a commit).
- **Who:** "User" means the user looked and reported; "Claude" means Claude Code ran it, in
  the window with real input events where it says so.

### SPEC §9 manual tests

| # | Test | Status | Tested by | Where | What was observed |
|---|---|---|---|---|---|
| 1 | Dev server on 3000 detected | Tested-Pass | User, Claude | backend, dev build, installed | Socket and PID match `netstat` (1a); row seen by the user (1b); row in the installed app (I5) |
| 2 | Two servers on different ports both appear | Tested-Pass | User, Claude | backend, dev build, installed | One process on 3000 and 8080 (2a, 2b); two separate processes: F1 |
| 3 | Stopped server disappears after refresh | Tested-Pass | User, Claude | backend, dev build | 31 → 28 sockets, none on the test ports (3a); rows gone after F5 (3b) |
| 4 | Service on 127.0.0.1 shows that address | Tested-Pass | User, Claude | backend, dev build, installed | `127.0.0.1` (4); panel "127.0.0.1 Loopback only" (I6) |
| 5 | IPv6 listener | Tested-Pass | User, Claude | backend, dev build | `::1` on 5173 (5) |
| 6 | Search by port, PID, name, address | Tested-Pass | User, Claude | dev build, browser mock, automated, installed | User: "It works" (6b); every field in the mock (6a); 15 filter tests (6c); installed: F3 |
| 7 | Process details | Tested-Pass | Claude | dev build, installed | Name, PID, user, parent PID, start time, path, Metadata Complete (7, I6) |
| 8 | Terminate a disposable test server after confirmation | Tested-Pass | Claude | dev build, installed | Exit, toast, rows gone, no UAC (8b, 8c); installed: F4 |
| 9 | Restricted metadata gives graceful partial results | Tested-Pass | Claude | dev build, installed | Panel limitation lines for svchost, lsass and System read in the dev build (C8.5, not as a recorded row); recorded on the installed build: F2 |
| 10 | No development server listening: empty state | Tested-Pass | User, Claude | dev build, browser mock, automated | Common dev ports filter empty with its note (10a). The true "No listening ports" screen only in the mock and automated tests (10b, 10c): Windows services always listen |
| 11 | Process exits between scan and termination | Tested-Pass | Claude | dev build | "already exited" toast, nothing else ended (11a, 11b) |
| 12 | PortSleuth cannot terminate itself | Tested-Pass | Claude | automated, dev build | Refused before any OS call (12a); no PortSleuth row in a normal run (12b); its WebView2 child refused by a real-process test and shown with "PortSleuth started this process" in the dev build (C8.5) |

### Definition of done (SPEC §9)

| Item | Status | Tested by | Where | Evidence |
|---|---|---|---|---|
| The app launches on the target OS | Tested-Pass | Claude, User | installed, dev build | Start-menu launch of the installed build (I5); Windows 11 only |
| It lists listening TCP ports | Tested-Pass | Claude, User | backend, dev build, installed | 1a (matches `netstat`), 1b, 2a, 2b, I5 |
| It associates ports with PIDs where permissions allow | Tested-Pass | Claude | backend, installed | PIDs match `netstat` (1a); restricted processes still show their PID (F2) |
| It displays process names and available metadata | Tested-Pass | Claude | dev build, installed | 7, I6; "Unavailable" with a reason where Windows refuses (F2) |
| Search works | Tested-Pass | User, Claude | dev build, browser mock, automated, installed | 6a, 6b, 6c, F3 |
| Refresh works and handles errors safely | Tested-Pass | User, Claude | dev build, installed; errors: browser mock and automated only | Refresh: 3b, I5. Scan failures with and without kept results: mock and App tests only (C4.4, C4.5, C7.1); no real backend failure was forced |
| Process details are visible | Tested-Pass | Claude | dev build, installed | 7, I6 |
| Termination requires explicit confirmation | Tested-Pass | Claude | dev build, installed, automated | Dialog with Cancel focused, Esc cancels (C1, I7); "cancel never calls the backend" App test |
| Termination is validated and reports success/failure | Tested-Pass | Claude | dev build, installed, automated | Success (8b, F4), already exited (11a), more privileged refused (E1b), self refused (12a). "Access denied" only in automated tests |
| No paid API, account, cloud service or hosted backend | Tested-Pass | Claude | automated, installed | Nothing to sign up for or pay; no plugins and IPC as the only `connect-src` (security baseline tests); a fetch blocked by the CSP in the release exe (I2); no network crate in `Cargo.toml`. **But see finding F3:** PortSleuth's WebView2 processes connected to remote HTTPS addresses on their own (F5); after the fix one connection at launch remains (F5b) |
| The README explains installation, permissions, limitations and supported OSes | Tested-Pass | Claude | review | `README.md` sections Install, Permissions, Known limitations, Supported platforms (C9.2) |

### Remains unverified

1. Windows 10: nothing was run on it.
2. The SmartScreen warning as users meet it: on one PC a downloaded, Internet-marked copy
   opened with no warning (R1, R2), but the mark was set by Claude Code rather than a browser,
   and no browser download warning was checked. Whether SmartScreen warns elsewhere is unknown.
3. The real "Permission denied" result of a terminate: Windows let the unelevated app end
   every candidate that PortSleuth does not protect (finding F1); automated tests only.
4. The true "No listening ports" screen and the scan-failure states: browser mock and
   automated tests only.
5. The service-process caution callout inside the terminate dialog: seen in the browser mock
   (axe pass, C8.3) only; in the real window the hint was read without opening the dialog.
6. Refusing PortSleuth's own WebView2 child from the window: real-process automated test only;
   confirming it in the window would aim at a process that is not a test server.
7. Ctrl+F not opening WebView2's own find bar (X1): not reported.
8. Reduced motion with the Windows setting on, and Narrator's actual speech: checked in code
   and at the UI Automation layer only (A8, N1–N6).
9. The light theme in the real window: checked in the browser mock only (C8.3).
10. Filter speed with 250 rows: browser mock only; the real app never has that many.
11. The MSI installer: built, not installed.
12. Running PortSleuth as administrator: not tested.
13. Linux: not built.
14. The interactive uninstall from Settings, including its "delete app data" option: only the
    silent uninstall was run (F6).
15. Who receives WebView2's launch connection (finding F3) and what it carries: not
    identified. Whether the switches also hold on Windows 10 or other WebView2 versions: not
    checked.

## C4.6: core scan, search and refresh flow

- **Date:** 2026-11-29, branch `chunk/C4-table`; app code as of `72642bd` (C4.5), plus the
  fix `3a41dee` (C4.6a) where marked.
- **Platform:** Windows 11 x64, unelevated.
- **Test servers:** `node scripts/test-servers.mjs` (one process listening on `127.0.0.1:3000`,
  `0.0.0.0:8080` and `[::1]:5173`), started and stopped by Claude Code.
- **Environments:**
  - *dev build*: `npm run tauri dev`, the real Rust backend in a WebView2 window;
  - *backend*: `src-tauri/examples/scan_json.rs`, the same budgeted scan as the
    `scan_listening_ports` command, printed as JSON, compared with `netstat -ano`;
  - *browser mock*: `npm run dev` in a browser, with the mock backend and its fixtures;
  - *automated*: `npm run verify` (Vitest and cargo test).
- **In scope:** SPEC §9 tests 1–6 and 10, plus two checks deferred to this pass from C4.3 and
  C4.4. Tests 7, 8, 9, 11 and 12 need the details panel or termination and are listed under
  "Not in this pass".

| ID | Test | Steps | Expected | Actual | Result | Tested by | Environment |
|---|---|---|---|---|---|---|---|
| 1a | Dev server on 3000 detected | Start test servers (PID 4752); run `scan_json`; run `netstat -ano` | A LISTEN socket on port 3000 with PID 4752 | `127.0.0.1:3000`, PID 4752, `node.exe`, metadata `available`; 31 sockets in 11 ms; `netstat` lists the same socket and PID | Pass | Claude | backend |
| 1b | Dev server on 3000 detected | Start test servers (PID 22728); open the app | A row for port 3000, PID 22728, `node.exe` | User: "Yes" | Pass | User | dev build |
| 2a | Two servers on different ports | Same run as 1a | Sockets on 3000 and 8080 | `127.0.0.1:3000` and `0.0.0.0:8080`, both PID 4752, plus `[::1]:5173` | Pass | Claude | backend |
| 2b | Two servers on different ports | Same run as 1b | Rows for 3000 and 8080 | User: "Yes" | Pass | User | dev build |
| 3a | Stopped server disappears | Stop the test servers; check `netstat`; run `scan_json` again | No sockets on 3000, 5173 or 8080 | `netstat`: none on those ports. Scan: 28 sockets (was 31), none on 3000, 5173 or 8080 | Pass | Claude | backend |
| 3b | Stopped server disappears | With the app open, Claude stops the test servers; user presses F5 | Rows for 3000, 5173 and 8080 gone | User: "Yes" | Pass | User | dev build |
| 4 | Service bound to 127.0.0.1 shows that address | Read the address chip on the 3000 row (1b run); backend run 1a | `127.0.0.1` | Backend: `127.0.0.1`. User: "127.0.0.1" | Pass | Claude, User | backend, dev build |
| 5 | IPv6 listener | Read the address chip on the 5173 row (1b run); backend run 1a | `::1` | Backend: `::1`, PID 4752. User: "::1" | Pass | Claude, User | backend, dev build |
| 6a | Search by port, PID, process name and address | Type `3000`, `21036`, `JAVA`, `127.0.0.1`, `::1`, `:5432` and `nginx` in the search | One matching row each; a no-match state for `nginx` | 3000 → port 3000 row; 21036 → port 5173 (PID 21036); JAVA → port 8080 (`java.exe`); 127.0.0.1 → port 5173; ::1 → port 9229; :5432 → port 5432; each "1 of 6 ports". nginx → "No ports match “nginx”", "0 of 6 ports" | Pass | Claude | browser mock |
| 6b | Search by port, PID, process name and address | Ctrl+F; type `3000`, `22728` (PID), `node`, `::1`, pressing Esc between them | Matching rows only; Esc clears search and filter | User: "It works." Esc with the cursor in the search: user: "Yes" (search cleared, all rows back) | Pass | User | dev build |
| 6c | Search by port, PID, process name and address | `src/lib/filter.test.ts` (15 tests) and the search tests in `src/App.test.tsx` | Each field matches; numbers match port or PID only; `:port` exact; no rescan | All passed in `npm run verify` (129 frontend tests) | Pass | Claude | automated |
| 10a | No dev server listening | With the test servers stopped, select the Common dev ports filter (3b run) | No rows; the table explains that no common development port is listening | User: "Matches with expected result" ("No ports match this filter", none of the common development ports listening). Backend run 3a: no socket on any of the 10 listed ports | Pass | User, Claude | dev build, backend |
| 10b | No listening ports at all (empty state) | Open `?fixture=empty` | "No listening ports" with an explanation, Refresh, and counts of 0 | Heading "No listening ports"; body "Nothing on this computer is listening on a TCP port right now. PortSleuth lists every port in the listening state and the program that owns it." and "Start a server and press F5, or turn on auto-refresh."; stats 0 / 0 / 0; status "Scan complete · 0 sockets · 12 ms" | Pass | Claude | browser mock |
| 10c | No listening ports at all (empty state) | `src/App.test.tsx`, state 3 | Same as 10b; Refresh rescans | Passed | Pass | Claude | automated |
| X1 | Ctrl+F does not open WebView2's own find bar (deferred from C4.3) | Press Ctrl+F in the app | The search field takes focus; no separate find bar | Search focus confirmed as part of 6b ("It works"); whether a WebView2 find bar appeared was not reported | Not tested | User | dev build |
| X2 | Auto-refresh pauses while minimised (deferred from C4.4), before the fix | Auto-refresh on; `visibilitychange` listener pasted into the DevTools console; minimise and restore | `hidden`, then `visible` logged; no scans while minimised | Nothing logged: WebView2 never reported the window as hidden, so auto-refresh kept scanning | Fail | User | dev build |
| X3 | Auto-refresh pauses while minimised, after fix C4.6a | `tauri dev` with temporary logging of each minimise check; auto-refresh on (user); Claude minimises the window by handle for 16 s, then restores it | No scan while minimised; scans resume within about 5 s of restoring | Minimised: 3 checks answered `true`, no scan. Restored: the next check answered `false` and a scan followed. Every answer matched Windows' `IsIconic`; no scan followed a `true` anywhere in the run | Pass | Claude (user switched auto-refresh on) | dev build |

### Failures and fixes

- **X2 → C4.6a (`3a41dee`):** WebView2 under Tauri does not set `document.visibilityState` to
  hidden on minimise. Auto-refresh now asks a read-only Rust command
  (`is_main_window_minimized`) before each automatic scan and skips the scan while the window is
  minimised. Details are in `docs/DEBUG_LOG.md`.
- A first manual check of the fix (DevTools Network tab) was reported as "scans kept running".
  The logged run (X3) showed the continuing requests were the minimise checks themselves, which
  keep running every 5 s by design; no scan ran while minimised.

### Not in this pass

| SPEC §9 test | Why | Planned |
|---|---|---|
| 7. Select a process and verify its details | Details panel not built | C5 |
| 8. Terminate a disposable test server after confirmation | Termination not built | C6 |
| 9. Restricted metadata gives graceful partial results | Table side seen in the dev build (Unknown process, Partial tags, status-bar warning) but not run as a recorded test; the details side needs the panel | C5 |
| 11. Process exits between scan and termination | Termination not built | C6 |
| 12. PortSleuth cannot terminate itself | Termination not built | C6 |

### Limits of this pass

- The true "No listening ports" screen cannot appear in the real app on Windows, because system
  services (for example port 445) always listen. It was checked in the browser mock and in
  automated tests only (10b, 10c).
- The scan-failure states (SPEC §6 state 6) were checked in the browser mock and automated tests
  (C4.4, C4.5); a real backend failure was not forced in the dev build.
- A window covered by other windows still counts as visible, so auto-refresh continues there.

## C6.5: termination

- **Date:** 2026-11-29, branch `chunk/C6-terminate`; app code as of `3c0c6d0` (C6.4), plus the
  fixes `d6e46ac` and `03bc38c` found by this pass where marked.
- **Platform:** Windows 11 x64. PortSleuth ran unelevated (token elevation read: not elevated).
- **Test servers:** only `node scripts/test-servers.mjs` (one process listening on
  `127.0.0.1:3000`, `0.0.0.0:8080` and `[::1]:5173`). Claude Code started and stopped each one,
  except the elevated server in E1, which the user started from a separate *Run as administrator*
  window. No other process was terminated.
- **Environments:**
  - *dev build*: `npm run tauri dev`, the real Rust backend in a WebView2 window. For this pass
    only, WebView2 remote debugging was on (`WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS`, port 9223 on
    localhost), and Claude Code drove the window through the DevTools Protocol with real mouse
    and key events (`Input.dispatchMouseEvent`, `Input.dispatchKeyEvent`), at the user's request,
    instead of a needs-you checklist;
  - *automated*: `npm run verify` (Vitest and cargo test).
- **UAC:** during every confirm, a watcher polled for `consent.exe` (the UAC prompt) every
  200 ms; it never appeared.
- **In scope:** SPEC §9 tests 7, 8, 11 and 12, plus the protected row, Cancel, and a server
  started elevated (E1).

| ID | Test | Steps | Expected | Actual | Result | Tested by | Environment |
|---|---|---|---|---|---|---|---|
| 7 | Select a process and verify its details | Server 1 (PID 25104); click the 3000 row | Panel with name, PID, path, start time, metadata | `node.exe`, PID 25104, user and parent PID read, "Started Today 07:43:06", Metadata Complete, path `C:\Program Files\nodejs\node.exe`, Terminate… enabled | Pass | Claude | dev build |
| P1 | Protected row offers no termination | Click the 445 row (System, PID 4); click Terminate…; hover | Inert, with the protected hint; no dialog | `aria-disabled="true"`; no dialog; tooltip "Protected Windows process. PortSleuth never ends it." | Pass | Claude | dev build |
| C1 | Cancel leaves the process running | Server 1: 3000 row, Terminate…; read the dialog; press Esc | Dialog with process, PID, path, ports held and the warning; Cancel focused; Esc closes only the dialog | "Terminate node.exe?", PID 25104, path, Ports held 3000, 5173, 8080, the immediate-termination warning; focus on Cancel; Esc closed the dialog, the panel stayed, focus returned to Terminate…; server still listening | Pass | Claude | dev build |
| 8a | Terminate a disposable test server after confirmation | Server 1: Terminate…, then Terminate node.exe | Process ends; success toast; rows gone; no UAC | Server 1 exited; rows 3000, 5173 and 8080 gone; panel closed; no UAC. The driver script crashed before reading the toast (see Failures), and the success toast had left after 5 s. Focus ended on the page | Pass (toast in 8b), focus Fail | Claude | dev build |
| 8b | Terminate a disposable test server after confirmation (rerun) | Server 2 (PID 19740): F5, 3000 row, Terminate…, Terminate node.exe | As 8a, with the toast read | In flight: "Terminating node.exe…" and Cancel both disabled, `aria-busy="true"`, focus on the dialog. After: toast "node.exe terminated / PID 19740 has ended. Ports 3000, 5173 and 8080 are free. The list has been refreshed."; rows gone; panel closed; process exited; no UAC; toast gone after 5 s. Focus ended on the page | Pass, focus Fail | Claude | dev build |
| 8c | Focus after a successful terminate, after fix `d6e46ac` | Server 3 (PID 22308): same steps | Focus on the table | Same toast and rows as 8b; focus on the first table row | Pass | Claude | dev build |
| 11a | Process exits between scan and termination | Server 4 (PID 17224): open the dialog; Ctrl+C in the server's terminal ("Stopped."); click Terminate node.exe | "Already exited" toast; list refreshed; nothing else terminated | Toast "node.exe already exited / node.exe (PID 17224) is no longer running. The list has been refreshed."; rows gone; panel kept with its "no longer listening" notice. Focus ended on the page | Pass, focus Fail | Claude | dev build |
| 11b | Focus after "already exited", after fix `03bc38c` | Server 5 (PID 23840): same steps | Focus stays on Terminate… | Same toast; focus on the now inert Terminate…, tooltip "This port is no longer listening. Refresh to see what holds it now." | Pass | Claude | dev build |
| 12a | PortSleuth cannot terminate itself | `terminate_guard::tests::portsleuth_never_terminates_itself` (C6.1), `terminate::tests::pid_0_pid_4_and_portsleuth_never_reach_the_os`, `terminate_tests::portsleuth_never_terminates_itself` (C6.2, real process) | Refused with "PortSleuth cannot terminate itself."; no OS call for PortSleuth's PID | All three passed (`cargo test`) | Pass | Claude | automated |
| 12b | What the UI shows for PortSleuth's own process | Before the debug run: listening sockets of `portsleuth.exe` and its children; in the debug run: F5 and look for its rows | No row for `portsleuth.exe` | Normal run: no listening socket for `portsleuth.exe` or its WebView2 child, so no row can appear. Debug run: no `portsleuth.exe` row, but its WebView2 child (`msedgewebview2.exe`, parent `portsleuth.exe`) listened on the debug port 9223 with Terminate… enabled (finding F2; nothing confirmed) | Pass, with finding | Claude | dev build |
| E1 | Elevated server, PortSleuth unelevated | User starts the server from a *Run as administrator* window (PID 2324, token elevated; its PowerShell token elevated); Claude: F5, 3000 row, Terminate…, Terminate node.exe | Permission message, no UAC prompt, server still running | No UAC prompt. Panel read the process fully (Metadata Complete), Terminate… enabled. Toast "node.exe terminated / PID 2324 has ended. Ports 3000, 5173 and 8080 are free. The list has been refreshed."; process exited. Windows granted the terminate right to the unelevated app (finding F1) | Fail (expectation not met; no elevation used) | Claude (user started the server) | dev build |
| E1b | Elevated server after fix `54638a6` (gate G2 re-run) | User starts the server from a separate *Run as administrator* window (node PID 9532, token elevated); PortSleuth PID 11028 (token not elevated); Claude: F5, 3000 row, Terminate…, Terminate node.exe | Refused as more privileged; no UAC prompt; server still running | No UAC prompt. In flight both buttons disabled. Toast "Protected process / node.exe (PID 9532) runs with higher privileges than PortSleuth (for example as administrator). PortSleuth does not end it; if you trust this process, end it from an elevated tool. The list has been refreshed."; PID 9532 still running; rows still there after F5; focus on Terminate… | Pass | Claude (user started the server) | dev build |

### Failures and fixes

- **8a, 8b → `d6e46ac`:** after a successful terminate, focus moved to the selected row as soon as
  the dialog closed, and the rescan then removed that row, so focus fell to the page. Focus now
  moves only after the rescan (`onRescanned`). New App test with a rescan that answers after the
  render. Details in `docs/DEBUG_LOG.md`.
- **11a → `03bc38c`:** after "already exited", focus returned to Terminate…, but the rescan
  swapped it for a different (inert) element. The panel now keeps one button and toggles its
  state. New App test. Details in `docs/DEBUG_LOG.md`.
- **Test tooling:** the first run of 8a lost its toast reading because a shell-quoted expression
  in Claude Code's DevTools driver did not parse; the terminate itself ran. 8b repeated it with
  the expressions moved into a file.
- **E1 setup:** two attempts ran the "elevated" server in this app's Terminal panel, which runs
  unelevated (parent `claude.exe`); Claude Code stopped those two test-server copies. An earlier
  quick check that opened a full handle to the server was not a valid elevation test (it also
  opened the elevated process); elevation was then read from the process token.

### Findings

- **F1 (E1): an unelevated PortSleuth can terminate an elevated process of the same user.**
  `OpenProcess(PROCESS_TERMINATE …)` and `TerminateProcess` succeeded on an elevated node.exe from
  the unelevated app, with no UAC prompt and no privilege change (constraint 2 holds). The likely
  cause is that the integrity check that blocks writes "up" to a higher-integrity process does
  not cover the terminate right; this was observed, not confirmed in Microsoft documentation. So
  the real `access_denied` path is still unexercised in the dev build; it is covered only by the
  fake-terminator test (`access_denied_after_the_guard_allows_is_explained_without_elevation`).
  Exercising it needs a process of another account or a service, which this pass does not touch.
  **Resolved at gate G2** (user decision): PortSleuth now refuses a process more privileged than
  itself (`54638a6`); E1b shows the refusal on a real elevated server.
- **F2 (12b): PortSleuth's own WebView2 child is not protected.** It appeared only because remote
  debugging was on; in the normal run it had no listening socket. The guard protects
  PortSleuth's own PID only. Whether to also protect PortSleuth's child processes was put to the user.
  **Fixed after this pass** (user decision, 2026-11-29; commit `fix(terminate): refuse processes
  PortSleuth started`): the snapshot read right before terminating now includes the process's
  ancestor chain (a parent counts only if it started before its child), and the guard refuses
  the process when PortSleuth's PID is in it, with "PortSleuth cannot terminate itself or a
  process it started." Covered by pure guard tests and a real-process test in which the command
  refuses a child of the calling process and the child keeps running. Not rechecked in the
  window: confirming on PortSleuth's own WebView2 child would aim at a process that is not a
  test server.

### Not in this pass

| Check | Why | Planned |
|---|---|---|
| Real "Permission denied" toast | Windows allowed the only safe candidate (F1); other accounts' processes are out of bounds | Open |
| Service-process caution callout in the dialog | Needs a backend caution tier, not built | Open |
| SPEC §9 test 9 (restricted metadata) as a recorded row | Seen throughout (Partial rows, panel limitations) but not run as its own test here | C9.3 |

## C7.2: accessibility

- **Date:** 2026-11-29, branch `chunk/C7-hardening`, commits C7.2a–d.
- **Tools:** axe-core 4.14.0 (WCAG 2.0–2.2 A/AA and best practice); `impeccable detect`;
  real key events in the browser pane; WebView2 remote debugging on 127.0.0.1 only for the
  real-window runs.

| ID | Check | Environment | Result |
|---|---|---|---|
| A1 | axe: default table, details panel, terminate dialog, success toast | browser mock | 0 violations, 0 incomplete; color-contrast passing |
| A2 | axe: failed first scan with Details open, banner over kept results with a failure toast, empty scan, no-match search | browser mock | 0 violations; before C7.2c one incomplete (empty rowgroup) on empty, failed and no-match, now 0 |
| A3 | axe: table (18 rows), details panel, terminate dialog (cancelled; nothing confirmed) | real window, `tauri dev` | Table 0/0, 124 contrast nodes passing; panel: `scrollable-region-focusable` found and fixed (C7.2d), then 0/0; dialog 0/0 |
| A4 | `impeccable detect --cdp` | real window | No findings |
| A5 | Contrast of every token pair, both themes (`contrast.test.ts`) | automated | 107 of 107 after the light status colours changed (7 failed before) |
| A6 | Tab order and visible focus | browser mock | Switch, Refresh, search, 3 filters, 5 sort headers, one grid stop, Close, Copy, Terminate…, toast Dismiss; 2 px outline on each |
| A7 | Focus after closing the panel, Esc, Cancel, Dismiss | browser mock | Row regains focus each time; Dismiss dropped focus to the page before C7.2b |
| A8 | Reduced motion | code review and `motion.test.ts` | Global rule removes all animation and transitions; every animated cue has a non-motion twin. Not seen with the OS setting on (no emulation in these tools) |

### Screen-reader pass (run by Claude Code instead of a needs-you list, at the user's request)

Narrator reads what Windows UI Automation (UIA) exposes, so the six checks were run at that layer
in the real window (`npm run tauri dev`): a read-only UIA listener (UIAutomationClient, in
PowerShell) logged focus changes and `LiveRegionChanged` events while real key events reached
the page over the WebView2 debug port (127.0.0.1 only). Focus events need the window active, so
it was brought to the front for steps 1, 5 and 6. Narrator itself was not started and its speech
was not captured: this checks what it is given, not how it voices it. Test server: one
`scripts/test-servers.mjs` process; nothing was terminated.

| ID | Step | Expected | UIA observed | Result |
|---|---|---|---|---|
| N1 | Tab into the table | Row read with its label and selection | FOCUS row "Port 135, svchost.exe, PID 1772" selected=False | Pass |
| N2 | Ctrl+F, type `3000`, Esc | Count read after typing | LIVE "1 of 21 ports" (twice, one change); "21 ports" after Esc. After fix: "Showing 10 of 21 ports", "Showing 1 of 21 ports", "Showing 21 ports" | Pass |
| N3 | Tab to the filters | Name with count, pressed state | toggle button "All , 21" toggle=On; "Common dev ports , 3" toggle=Off | Pass |
| N4 | Auto-refresh on for 15 s or more | Nothing repeated | Status bar: no events. **Toolbar count: "26 ports", "22 ports", "24 ports" as scans changed it (fail)**. After fix: 17 s and 30 s runs with no events, including while the count went 21 → 18 when the test servers stopped. Control: a scan with auto-refresh off was read ("Scanning…", "Scan complete · 33 sockets · 13 ms") | Pass after fix |
| N5 | Enter on a row, then Tab | Close, region, Copy, Terminate…; is opening announced? | Tab order as expected (Close details, region "Port and process information", Copy path, Terminate…). **Opening was silent.** After fix: LIVE "Details for port 3000 open. Press Tab to read them." | Pass after fix |
| N6 | Terminate… on the test server, then Esc | Dialog title and warning read, Cancel focused, Esc back to Terminate… | LIVE alert dialog "Terminate node.exe?"; FOCUS **button "Cancel Esc"** (keycap read aloud); Esc → FOCUS "Terminate…"; server still listening. After fix: button "Cancel" accel="Escape". Warning: Chromium's computed description of the dialog is the full warning (accessibility tree); the managed UIA client cannot read the FullDescription property, so it was confirmed there instead | Pass after fix |

Also re-run in the real window after the fixes: axe 0 violations on the table and panel (21 rows,
143 contrast nodes passing); one run showed a transient `aria-valid-attr-value` incomplete right
after the dialog closed, absent in three repeat runs.

## C9.1: installer build and installed app

- **Date:** 2026-11-29, branch `chunk/C9-release`, release build of the C9.1 working tree.
- **Platform:** Windows 11 x64, unelevated.
- **Build:** `npm run tauri build` (release profile, LTO), exit 0. First build downloaded NSIS
  3.13, `nsis_tauri_utils` 0.5.3 and WiX 3.14 from GitHub; the bundler validated each hash.
- **Run by Claude Code** instead of a needs-you checklist, at the user's request: a silent
  install (`/S`), the app started through its Start-menu shortcut with WebView2 remote
  debugging on 127.0.0.1 only, and real mouse and key events (`Input.dispatchMouseEvent`,
  `Input.dispatchKeyEvent`). Test server: one `scripts/test-servers.mjs` process, started and
  stopped by Claude Code. Nothing was terminated; the dialog's confirm button was never pressed.

| ID | Test | Expected | Actual | Result | Environment |
|---|---|---|---|---|---|
| I1 | Production bundle has no mock or token preview | No mock markers; dev URL switches ignored | `check:no-mock` OK and no marker in `dist/`; in the release exe `?preview=token-preview`, `?fixture=large` and `?fixture=error` all show the real table (17 rows), no preview page | Pass | release exe |
| I2 | Strict CSP in the release exe | `'self'` only, IPC as the only `connect-src`, no `unsafe-*` | CSP header as configured plus one Tauri hash in `script-src`; inline script, string `setTimeout` and a fetch to the app's own origin each blocked with a CSP violation; prototype frozen; no `window.__TAURI__` | Pass | release exe |
| I3 | NSIS install, per user, no UAC | Installs without elevation | Exit code 0; `consent.exe` never seen (polled every 200 ms); uninstall entry in HKCU only, `%LOCALAPPDATA%\PortSleuth`, Start-menu shortcut created; installed size 4.37 MiB | Pass | installed |
| I4 | Icon | App mark, not the template logo | The installed exe's icon is the magnifier mark | Pass | installed |
| I5 | Launch from the Start menu and scan | Window with rows | Started via `PortSleuth.lnk`; 20 rows; after F5 "Scan complete · 32 sockets · 13 ms"; row "Port 3000, node.exe" with the test server's PID | Pass | installed |
| I6 | Details | Panel with path and start time | Bindings `127.0.0.1` (loopback only), PID, user, parent PID, start time, Metadata Complete, path `C:\Program Files\nodejs\node.exe`, Terminate… "Asks for confirmation first." | Pass | installed |
| I7 | Terminate dialog, cancelled | Dialog with process, PID, path, ports and warning; Cancel focused; Esc closes it; process keeps running | "Terminate node.exe?", PID, path, ports 3000, 5173, 8080, the immediate-termination warning; focus on Cancel; Esc closed it, focus back on Terminate…; after F5 port 3000 still listed and the process still running | Pass | installed |

### Not in this pass

| Check | Why | Planned |
|---|---|---|
| SmartScreen warning | A locally built installer has no Mark of the Web, so SmartScreen does not run; it can only be seen on a downloaded copy | Run after the release: no warning shown (R1, R2) |
| Interactive (non-silent) install and uninstall | The silent install covers the same per-user steps; uninstall is part of the gate | C9.G |
| MSI install | Built only; its WiX source sets `InstallScope="perMachine"`, so installing it needs administrator rights (not run). NSIS is the release installer | Not planned |

## C9.3: final checks on the installed build

- **Date:** 2026-11-29, branch `chunk/C9-release`; the C9.1 installer (release build).
- **Platform:** Windows 11 x64, unelevated.
- **Run by Claude Code** at the user's request instead of the needs-you checklist: started
  through the Start-menu shortcut with WebView2 remote debugging on 127.0.0.1 only, real mouse
  and key events. Test servers, both started and stopped by Claude Code: process A
  (`scripts/test-servers.mjs`, ports 3000, 8080, 5173) and process B (a one-line Node server on
  `127.0.0.1:3001`). Only process B was terminated, after the driver checked that the dialog
  named `node.exe` with B's PID and port 3001.

| ID | Test | Expected | Actual | Result |
|---|---|---|---|---|
| F1 | Two separate servers (SPEC §9 test 2) | Rows for both processes | After F5, 21 rows, among them "Port 3000, node.exe" with A's PID and "Port 3001, node.exe" with B's PID | Pass |
| F2 | Restricted metadata (test 9) | Partial results with reasons, no guesses | **System (445, PID 4):** Metadata "Partial · access denied"; User and Started "Unavailable · access denied"; Parent PID "Unavailable"; Executable path "None · kernel process"; a limitation line per field; Terminate… inert with "Protected Windows process. PortSleuth never ends it." **svchost.exe (135):** PID and parent PID shown; path, user and start time "Unavailable · access denied" with one limitation line saying Windows denied access and PortSleuth does not request administrator rights; Terminate… inert with "Windows won't let PortSleuth read this process, so PortSleuth won't terminate it." | Pass |
| F3 | Search in the release build (test 6) | One row for `3001`; Esc restores all | Ctrl+F focused the search; `3001` left only "Port 3001, node.exe"; Esc brought back all 21 rows | Pass |
| F4 | Terminate after confirmation in the release build (test 8) | Process B ends; toast; A untouched | Dialog "Terminate node.exe?", B's PID, path, "Ports held 3001", warning. After Terminate node.exe: toast "node.exe terminated / PID … has ended. Port 3001 is free. The list has been refreshed."; 3001 row gone; 3000 row kept; process B exited, process A still running | Pass |
| F5 | Network activity of PortSleuth's process tree | No remote connection (constraint 6) | Watcher on `Get-NetTCPConnection` for `portsleuth.exe` and its descendants, every 0.25–1 s. In four normal runs of the release exe (no debug port, 60–75 s each), a `msedgewebview2.exe` child opened HTTPS connections to remote addresses within 1–4 s of launch and again at about 60 s (`40.104.122.162`, `40.99.95.114`, `150.171.22.17`, `150.171.28.11`, port 443). `portsleuth.exe` itself opened none. During the F1–F4 run only the debug port's own loopback connections were seen | **Fail** (finding F3) |
| F5b | Network activity after the fix (WebView2 switches in `additionalBrowserArgs`) | No periodic connection; at most the launch connection | Same watcher, three normal runs of the rebuilt release exe, 90 s each: one HTTPS connection per run by a `msedgewebview2.exe` child at +2.6 to +4.1 s (`40.99.33.162` twice, `40.104.210.2`, port 443), nothing after it; `portsleuth.exe` none. The rebuilt exe still shows its rows, keeps the strict CSP and ignores `?preview=token-preview` | Pass for the fix; the launch connection remains (finding F3) |
| F6 | Uninstall | No UAC; program, shortcut and uninstall entry removed | Silent `uninstall.exe /S`: exit 0, `consent.exe` never seen; install folder, Start-menu shortcut and the HKCU uninstall entry removed. Left behind: `HKCU\Software\PortSleuth\PortSleuth` (the install folder path) and the WebView2 data folder `%LOCALAPPDATA%\dev.portsleuth.app` (48.7 MiB, created 2026-11-28 by dev runs, which share the identifier; a silent uninstall keeps app data) | Pass, with leftovers |

### Findings

- **F3 (F5): the WebView2 runtime makes network connections that PortSleuth does not.** The
  page cannot connect anywhere (CSP, I2) and the Rust code has no network crate, so the
  connections come from Microsoft's WebView2 runtime itself. Reverse DNS gave no name for
  `40.99.95.114`, so the receiver is not confirmed. Passing
  `--disable-background-networking --disable-component-update --disable-domain-reliability
  --no-pings` (with Tauri's default `--disable-features` list) through
  `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS` removed the connection at about 60 s but not the one
  at launch (one run each way). This contradicted constraint 6 and the README's "makes no
  network connections". **Handled** (user decision): the switches are now the main window's
  `additionalBrowserArgs`, guarded by a security-baseline test, and the README says that
  PortSleuth's own code makes no connections but WebView2 opens one at launch (F5b). The
  launch connection remains: accepted at gate G3 as known limitation F3 (user decision), with
  the switches kept as best-effort. Details in `docs/DEBUG_LOG.md`.
- **F6:** whether the leftovers are removed by the interactive uninstall's "delete app data"
  option was not checked.

## After the release: SmartScreen on the downloaded installer

- **Date:** 2026-11-29, release `v0.1.0`; Windows 11 x64, unelevated; run by Claude Code at the
  user's request. No SmartScreen value or policy set in the registry, so Windows' default
  applies.
- **Copy:** `PortSleuth_0.1.0_x64-setup.exe` downloaded from the release with
  `gh release download` into an empty folder; SHA-256 equal to `SHA256SUMS.txt`. `gh` adds no
  Mark of the Web, so Claude Code added the `Zone.Identifier` stream a browser writes
  (`ZoneId=3`, the release page as `ReferrerUrl`, the asset URL as `HostUrl`).
- **Method:** a UI Automation script watched for a SmartScreen window for 30 s, ready to read
  it, press More info and then Don't run (never Run anyway), and to close the installer at once
  if it started instead.

| ID | How it was opened | Expected | Actual | Result |
|---|---|---|---|---|
| R1 | `Start-Process` (ShellExecute from PowerShell) | A SmartScreen warning for an unsigned, Internet-marked file | No SmartScreen window; the installer process started after 7.6 s and the script closed it before any page was used | Warning not shown |
| R2 | `explorer.exe <file>` (as a double-click) | Same | No SmartScreen window; the installer started after 5.8 s and was closed | Warning not shown |

After both runs nothing was installed: no `%LOCALAPPDATA%\PortSleuth`, no Start-menu shortcut,
no uninstall entry. Why no warning appeared is not known: the reason could be this PC's
SmartScreen configuration, the manually set mark, or SmartScreen's verdict for this file. The
README now says a browser or SmartScreen may warn, and that this test saw no warning.
