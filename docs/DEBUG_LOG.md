# PortSleuth debug log

Step 7 of the `debug-protocol` skill: one entry per failure that needed investigation,
newest first. The fix commit hash goes in the entry once it exists.


## Template

```
## YYYY-MM-DD · C<n>.<m> · <symptom in one line>
- Reproduce: <command + error>
- Root cause: <what was actually wrong>
- Fix: <what changed, commit hash>
- Recognize it next time: <the tell-tale sign>
```

## Entries

## 2026-11-29 · C9.3 · PortSleuth's WebView2 processes connect to remote HTTPS addresses
- Reproduce: start `src-tauri/target/release/portsleuth.exe` normally (no debug port) and poll
  `Get-NetTCPConnection` every 0.25 s for the processes under it. Four runs of 60–75 s: a
  `msedgewebview2.exe` child connects to remote port 443 within 1–4 s of launch and again at
  about 60 s; `portsleuth.exe` itself never connects. Expected: no remote connection
  (constraint 6).
- Isolate: not PortSleuth's code. The page's CSP allows only IPC (a fetch to its own origin is
  blocked, C9.1 I2) and `Cargo.toml` has no network crate. The connections belong to the
  WebView2 runtime that Tauri hosts.
- Hypotheses: (1) WebView2's SmartScreen check: unlikely, Tauri already passes
  `--disable-features=…msSmartScreenProtection`; not tested on its own. (2) Chromium background
  networking (component updates, domain reliability, pings): partly confirmed, these switches
  removed the connection at about 60 s. (3) A WebView2 start-up request that those switches do
  not cover: the launch connection stayed (one run each way). Reverse DNS for `40.99.95.114`
  gave no name, so the receiver is not identified.
- Root cause: not confirmed. The WebView2 runtime's own network use, at least partly its
  background networking.
- Fix (user decision: switches plus an honest README): the main window's
  `additionalBrowserArgs` is wry's default `--disable-features=…` list plus
  `--disable-background-networking --disable-component-update --disable-domain-reliability
  --no-pings`; the default list is repeated because setting the field replaces it (wry 0.57.2
  `webview2/mod.rs`). New baseline test `webview2_background_networking_stays_off`. README
  Privacy and Known limitations now say WebView2 opens one connection at launch. Commit
  `fix(build): turn off WebView2 background networking`.
- Verified: rebuilt release, three 90 s normal runs: one connection at +2.6 to +4.1 s, none
  after (TEST_REPORT F5b); rows, CSP and the ignored dev switches unchanged. The launch
  connection remains: open, listed as a limitation.
- Further investigation after gate G3 FAIL (user: "keep investigating"), all unprivileged:
  - Owner: the WebView2 browser process (direct child of `portsleuth.exe`, parent of the other
    five WebView2 processes), not the network-service process. Seen at +2.6 to +6.8 s, to
    `52.98.38.98:443` in three runs.
  - Not Chromium's network stack: with `--log-net-log` (on Microsoft's WebView2 flags list,
    default capture mode, diagnostic run only) the log held no URL request at all, only a
    `wpad` proxy lookup, and never the remote address, while the watcher saw the connection.
  - The Windows DNS cache held no name for the address, so the name was resolved outside it.
  - Diagnostic-data level on this PC: `AllowTelemetry=1` (required only). No WebView2 policy.
    WebView2 runtime 158.0.4370.45.
  - Microsoft sources: the WebView2 flags page lists no telemetry, background-networking or
    configuration-service flag, and says production apps should not use browser flags at all
    ("might be removed or altered at any time"); the four switches in use are Chromium
    switches, not on that page. Microsoft staff in WebView2Feedback #1059 (2021): WebView2 is
    "considered a Windows component", its data collection follows the Windows diagnostic
    setting, and the "developer currently has no control over this".
  - Hypothesis (not confirmed): the launch connection is WebView2's required diagnostic data,
    sent by Microsoft code in the browser process. Confirming it needs the TLS server name,
    which needs an elevated packet capture (`pktmon`); not run, since nothing here elevates.
  - Stop rule: no documented switch left to test. Reported to the user with options.
  - Outcome: accepted at gate G3 as known limitation F3, switches kept as best-effort (user
    decision "Accept, keep switches"); README Privacy names the Windows diagnostic setting.
- Recognize it next time: remote connections owned by `msedgewebview2.exe` under
  `portsleuth.exe`, never by `portsleuth.exe` itself.

## 2026-11-29 · C6.G · Gate G2: an elevated process was terminated by the unelevated app (C6.5 E1)
- Reproduce: C6.5 E1. Test server started by the user from a Run as administrator window (node PID 2324; `TokenElevation` read: elevated). PortSleuth from `npm run tauri dev` (PID 20348; `TokenElevation`: not elevated). Confirmed Terminate: toast "node.exe terminated", process exited, no `consent.exe` seen in 10 s.
- Hypotheses: H2 PortSleuth was elevated: refuted (token). H3 the server was not elevated: refuted (token). H1, remaining: Windows grants the terminate right on a same-user elevated process to an unelevated one, likely because process integrity checks block write-type rights and terminate is not one (observed; not confirmed in Microsoft documentation). PortSleuth used no elevation, so constraint 2 holds.
- Fix (user decision: refuse elevated targets): the snapshot read right before terminating now compares the process's token integrity level with PortSleuth's own, and the guard refuses a strictly higher level (`MorePrivileged`) or an unreadable one (`PrivilegeUnknown`), after the identity check; shown as a protected process. Commit `fix(terminate): refuse processes more privileged than PortSleuth`; E1 rerun recorded in the gate re-run.
- Recognize it next time: a test expects "access denied" from a same-user elevated process; check `TokenElevation` on both sides and whether Windows grants the right at all before suspecting the app.

## 2026-11-29 · C6.5 · Focus fell to the page after an "already exited" result
- Reproduce: C6.5 real-window pass, test 11: dialog open on the server (PID 17224), server stopped with Ctrl+C, Terminate confirmed; the toast was right, but `document.activeElement` was `BODY`.
- Root cause: the dialog handed focus back to Terminate… correctly, but when the rescan marked the port gone, the panel rendered a different element for the inert button (a separate branch wrapped in a tooltip), so the focused button was removed. Same family as the success-focus entry below.
- Fix: `DetailsPanel` renders one Terminate… button in both states and only toggles `aria-disabled`, its click and the tooltip content. New App test (rescan answering after the render, the button focused as a real click does): fails without the fix, passes with it. Real window, server PID 23840: focus stays on the now-inert Terminate…, whose tooltip explains why. Separate `fix(ui)` commit before the C6.5 report.
- Recognize it next time: focus is lost when a control switches between enabled and disabled looks; check whether the two looks are different elements.

## 2026-11-29 · C6.5 · Focus fell to the page after a successful terminate
- Reproduce: C6.5 real-window pass (`npm run tauri dev` with WebView2 remote debugging, this run only), test servers terminated from the dialog twice (PIDs 25104 and 19740); afterwards `document.activeElement` was `BODY`. The C6.4 App test passed.
- Root cause: the refocus ran as soon as the dialog closed, onto the selected row from the old scan; the rescan (a real IPC round trip) then removed that row and focus fell to the page. In jsdom the mocked rescan resolved before React rendered, so the row was already gone and the test could not see it.
- Fix: `useTerminate` calls a new `onRescanned` after the rescan that follows a confirmed exit, and App moves focus to the table only then (the table gives its first row the tab stop when the selection is gone). New App test with a rescan that answers after the render: failed before the fix, passes after. Real window, server PID 22308: focus on a table row. Separate `fix(ui)` commit before the C6.5 report.
- Recognize it next time: focus is right in tests but lost in the app after an async refresh; check whether the element was focused before the data that removes it arrived.

## 2026-11-29 · C6.2 · New terminate baseline test flagged a doc comment
- Reproduce: `cargo test --test security_baseline`; `terminate_has_one_os_call_site_and_no_shell_or_elevation` panicked: "platform/windows/mod.rs contains `powershell`".
- Root cause: the new test matched whole files, and that module's doc comment says "no shell, no PowerShell, no netstat"; no code calls PowerShell.
- Fix: the new test checks code lines only (lines starting with `//` are skipped), for both the banned words and the `TerminateProcess(` call site; 9 of 9 baseline tests pass. Same commit as C6.2.
- Recognize it next time: a text-scan test fails on a file whose only match is a comment promising the opposite.

## 2026-11-29 · C5.3 · `npm run tauri dev` failed: Vite could not listen on 1420
- Reproduce: starting `tauri dev` for the C5.3 real-window check ended with "The beforeDevCommand terminated with a non-zero status code"; Vite's own error was the listen failure on port 1420.
- Root cause: the Vite server (node PID 7604) from Claude Code's C5.2 `tauri dev` run was still listening. Stopping that background task ended only its shell; four other processes of its tree were stopped by hand afterwards, but this grandchild was missed (same family as the C4.2 orphaned cargo).
- Fix: no code change; stopped PID 7604 after checking its start time matched that run. After any `tauri dev` run, Claude Code now checks port 1420 and the run's process tree before the next one.
- Recognize it next time: "beforeDevCommand terminated" right after a previous `tauri dev`; `Get-NetTCPConnection -LocalPort 1420 -State Listen` names the owner.

## 2026-11-29 · C5.2 · Service processes' start time blamed on Windows "not reporting" it
- Reproduce: in the C5.2 real-window check, the details of svchost (PID 1772), lsass, System and three service processes said "Start time unavailable: Windows did not report it for this process."
- Root cause: the C5.1 limitations builder treated only the path and user as handle-dependent. The start time is also read through a process handle (sysinfo, like `Get-Process`), which Windows denies for these processes; Windows itself does know it (`Get-CimInstance Win32_Process` returned CreationDate for all of them, unelevated). Hypothesis confirmed by that pair of reads: `Get-Process` gave no StartTime for the same PIDs.
- Fix: the start time now blames the denied handle like the path and user (details.rs and the mock's mirror); test `a_denied_handle_explains_only_the_fields_that_need_it`. Commit: fix(process) after 653875d.
- Recognize it next time: a field the OS can supply through another API is "not readable by PortSleuth", not "not reported by Windows". Reading the start time from the process list without a handle is a possible later improvement, not a C5 change.

## 2026-11-29 · C5.2 · Copy path reported "Copy failed" in the real window
- Reproduce: `npm run tauri dev` with WebView2 remote debugging (`WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9223`, this run only); the details panel's Copy, clicked through the DevTools Protocol, showed "Copy failed" and the Windows clipboard was unchanged.
- Root cause: not an app fault. `navigator.clipboard.writeText` threw `NotAllowedError: Document is not focused`: the window was being driven in the background. In the same page `clipboard-write` was "granted" and `isSecureContext` true, which refuted the other two hypotheses (WebView2 or Tauri refusing the permission; CSP or insecure context).
- Fix: none needed. With DevTools focus emulation on, Copy showed "Copied" and `Get-Clipboard` returned the displayed path exactly. A user's click focuses the window first.
- Recognize it next time: automation of the real window must focus it (or emulate focus) before testing clipboard actions.

## 2026-11-29 · C4.6 · Auto-refresh kept scanning while the window was minimised
- Reproduce: in `npm run tauri dev`, with a `visibilitychange` listener pasted into the WebView2 console, minimising and restoring PortSleuth printed nothing; `document.visibilityState` stayed "visible", so `useDocumentVisible` never paused auto-refresh (C4.4 tested this in jsdom only).
- Root cause: WebView2 under Tauri does not report a minimised window to the page as hidden. Hypotheses: (1) no event fires on minimise — confirmed by the console check; (2) the event fires but the "paused" note was simply unseeable while minimised — refuted by the same check.
- Fix: a read-only `is_main_window_minimized` app command (Rust asks the window; own `allow-` permission, no core window or event permission) that auto-refresh asks right before each automatic scan, skipping it while true; a failed check counts as "not minimised". Commit: C4.6a.
- Verified: `tauri dev` with temporary `RUST_LOG` logging of each check (removed before the commit). The window was minimised by its handle (`ShowWindow`) for 16 s: 3 checks answered `Ok(true)` and no scan ran; after restoring, the next check answered `Ok(false)` and a scan followed. Across the whole run, every answer matched Windows' `IsIconic`, and no scan followed a `true`. A first manual check reported "scans kept running" from the DevTools Network tab; the log shows only the minimise checks continued, as designed.
- Recognize it next time: any page-visibility logic in this app; WebView2 visibility events cannot be trusted for minimise.

## 2026-11-29 · C4.4 · Rows stayed after stopping the test servers and pressing F5
- Reproduce: in the C4.4 manual check, Ctrl+C was pressed to stop `scripts/test-servers.mjs`, then F5 in PortSleuth; rows 3000, 5173 and 8080 stayed.
- Root cause: not a code fault. The Ctrl+C reached the terminal running `npm run tauri dev` (PortSleuth exited with STATUS_CONTROL_C_EXIT and was restarted), not the one running the test servers. `netstat -ano` showed all three ports still LISTENING on the servers' PID 3588, so PortSleuth was right to keep them.
- Fix: none needed. With Ctrl+C in the test-server terminal, F5 removed the rows, and auto-refresh brought them back within about 5 s after a restart.
- Recognize it next time: rows that "should" be gone still show the same PID; check `netstat -ano | findstr LISTEN` for that PID before suspecting the refresh.

## 2026-11-29 · C4.2 · Vitest workers timed out before running any test
- Reproduce: `npx vitest run src/lib/sortGroups` and the unchanged `src/lib/grouping` both failed with "[vitest-pool]: Failed to start forks worker … Timeout waiting for worker to respond" (also with `--pool=threads`). With `--environment node` the 11 grouping tests passed, but in 116 s (setup 85%); the same suite took about 2.5 s in C4.1.
- Root cause: disk I/O on the G: HDD was saturated (disk time about 1,900%, queue 19) by a `cargo test` build orphaned from Claude Code's own second `npm run verify` in C4.1, whose output was piped through `head`. The shell returned, but cargo, rustc and link kept running and writing about 27 MB/s. Not a code fault.
- Fix: no code change; the tests waited until the orphaned build finished. Claude Code no longer pipes `npm run verify` through `head` or similar; it saves the full output and reads that instead.
- Recognize it next time: a Vitest worker start timeout on files that passed before, plus slow directory listings; check `Get-Counter '\PhysicalDisk(*)\% Disk Time'` and look for a leftover cargo started by bash.

## 2026-11-29 · C3.3 · `npm run tauri dev` failed: port 1420 already in use
- Reproduce: the user's `npm run tauri dev` printed "Error: Port 1420 is already in use", then "The beforeDevCommand terminated with a non-zero status code".
- Root cause: the browser-mock server Claude Code started for screenshots (`npm run dev` through the in-app browser) was still listening on [::1]:1420 (netstat: PID 23472). `vite.config.ts` uses `strictPort`, so the second Vite exits instead of moving to another port, which is intended.
- Fix: stopped the mock server; netstat showed 1420 free. No code change. Claude Code stops its mock server before handing over a `tauri dev` check.
- Recognize it next time: "Port 1420 is already in use" at `tauri dev` start; check `netstat -ano | findstr :1420` for a leftover `npm run dev`.

## 2026-11-28 · C2.3 · No owner for service processes without admin rights (WTS fallback dropped)
- Reproduce: Task Manager showed NETWORK SERVICE for svchost PID 1772; PortSleuth showed no user. A `WTSEnumerateProcessesExW` fallback was tried; its test failed: owner of PID 4 not found.
- Root cause: unelevated, `WTSEnumerateProcessesExW(WTS_ANY_SESSION)` lists session-0 processes with no owner SID (117 of 283 entries had none; System, svchost and lsass among them), and their tokens cannot be opened either. Task Manager reads them because it runs elevated (its own path is unreadable from an unelevated shell).
- Fix: none possible within constraint 2 (no elevation). The fallback was removed before any commit; those rows stay `permission_denied` with the user unread. Recorded in `platform/windows/metadata.rs`.
- Recognize it next time: Task Manager shows more than PortSleuth for SYSTEM or service accounts. Compare with an unelevated tool before calling it a bug.

## 2026-11-28 · C2.2 · `tauri-build` rejected the permission `allow-scan_listening_ports`
- Reproduce: `cargo test` after adding `scan_listening_ports` to build.rs and the capability: "invalid plugin or permission identifier 'allow-scan_listening_ports': identifiers can only include lowercase ASCII, hyphens ...".
- Root cause: Tauri names a command's generated permission with `_` turned into `-` (`permissions/autogenerated/scan_listening_ports.toml` holds `allow-scan-listening-ports`). `security_baseline.rs` compared the permission with the command name verbatim, which only worked because `ping` has no underscore.
- Fix: the capability uses `allow-scan-listening-ports`; the baseline test applies the same `_` to `-` rule and still needs an exact match against a build.rs command. Separate `fix(build)` commit just before C2.2b.
- Recognize it next time: a permission error naming an identifier with `_`, for any command with a multi-word name.

## 2026-11-28 · C1.5 · First mock-backend test timed out under fake timers
- Reproduce: `npx vitest run`; "ping answers from the mock after the 300 ms delay" failed with "Test timed out in 5000ms" while later mock tests with the same timing passed.
- Root cause: the first call pays for loading `./mock/backend` through its dynamic import, so its 300 ms `setTimeout` was registered after the fake clock had already advanced, and never fired.
- Fix: preload the mock module in `beforeAll` in `src/lib/api.test.ts`; assertions unchanged. Same commit as C1.5.
- Recognize it next time: only the first test in a fake-timer group hangs, and the code under test reaches a module through `import()`.

## 2026-11-28 · C1.2 · devCsp not enforced under `tauri dev` (backfilled)
- Reproduce: WebView2 DevTools on the dev window showed no CSP; an inline script and `eval` both ran.
- Root cause: Tauri 2.12.5 applies `csp`/`devCsp` only in `get_asset` (tauri `src/manager/mod.rs`), i.e. to files it serves itself; in dev the webview loads Vite's URL directly.
- Fix: the Vite dev server sends `devCsp` (read from `tauri.conf.json`) as a header, with `Cache-Control: no-store`; 579f986.
- Recognize it next time: a CSP change has no effect in dev, or the page has no CSP header or meta tag.

## 2026-11-28 · C0.3 · `#[cfg(windows)] mod windows;` produced no graph edge
- Reproduce: `node tools/repo_graph/build.mjs` on a fixture repo; `platform/mod.rs -> platform/windows.rs` missing from the `mod` edges.
- Root cause: the `mod` regex required `mod` (or `pub`) at the start of the line, so an attribute on the same line blocked the match.
- Fix: allow leading `#[...]` attributes in the regex in `tools/repo_graph/lib.mjs`; fixed before the first graph commit, 188ba70.
- Recognize it next time: a cfg-gated platform module is missing from `REPO_MAP.md` or from `graph:query` on its parent.
