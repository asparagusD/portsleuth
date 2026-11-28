# Test report

Results of the manual and automated test passes against `docs/SPEC.md` §9. Each row records
what was observed, not what was intended. Later chunks add rows; the definition-of-done pass
(C9.3) builds on this file.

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
