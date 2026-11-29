# PortSleuth benchmarks

Record only measured numbers (CLAUDE.md constraint 7). Each row gives the date, the commit,
the build profile (debug or release) and how it was measured. Machine details stay generic
(e.g. "8-core laptop, Windows 11"), because this repo is public.

## Scan time (`scan_listening_ports`, 20 runs)

| Date | Commit | Build | Sockets | Min (ms) | Median (ms) | Max (ms) | Method |
|---|---|---|---|---|---|---|---|
| 2026-11-28 | C2.5 | debug | 28 | 8.9 | 9.1 | 12.5 | `scan_json --bench 20` (same `scan_with_budget` path as the command), run 1 of 2; laptop, Windows 11, unelevated |
| 2026-11-28 | C2.5 | debug | 28 | 8.7 | 9.4 | 12.7 | same, run 2 of 2 |
| 2026-11-28 | C2.5 | release | 28 | 9.1 | 9.5 | 13.0 | same, release profile (LTO), run 1 of 2 |
| 2026-11-28 | C2.5 | release | 28 | 8.6 | 8.9 | 12.3 | same, release profile (LTO), run 2 of 2 |
| 2026-11-29 | C7.3 | debug | 29 | 8.7 | 8.8 | 12.4 | `scan_json --bench 20`; laptop, Windows 11, unelevated |
| 2026-11-29 | C7.3 | release | 29 | 8.4 | 8.6 | 12.0 | same, release profile (LTO) |

Target median < 300 ms: met. Debug and release are about equal, so the time is spent in Windows
calls (socket tables, process snapshot, user list), not in PortSleuth's code.

## First data after launch (process start → first rows rendered)

| Date | Commit | Build | Time (ms) | Method |
|---|---|---|---|---|
| 2026-11-29 | C7.3 | debug (`tauri build --debug --no-bundle`, bundled frontend) | min 416, median 429, max 605 (10 runs; 605 is the first, cold) | `node scripts/bench-window.mjs launch <exe> 10`: from spawning the exe to the first labelled table row, read over the WebView2 debug port (127.0.0.1) every 5 ms; real scan data |

| 2026-11-29 | C9.G (`f1abe02`) | release, installed with the NSIS installer | min 397, median 409, max 448 (10 runs) | `node scripts/bench-window.mjs launch <installed portsleuth.exe> 10`, same method |

Target < 1.5 s: met.

## Filter latency (250 rows, keystroke → table updated)

| Date | Commit | Build | Median (ms) | Max (ms) | Method |
|---|---|---|---|---|---|
| 2026-11-29 | C7.3 | browser mock, React development build | 12.6 (p90 48.1; back to all 250 rows: 29.2) | 82.3 | `?fixture=large` (250 rows) in headless Edge over CDP; 132 real key events, one every 150 ms (six words typed and erased, twice); each timed from the input event to the second animation frame after it |

Target "no visible lag": met; every keystroke under 100 ms in the slower development build. The
real app has no 250-row data set (no mock in builds), so this is an upper bound. No virtualisation.

## Idle CPU (window open, auto-refresh off)

| Date | Commit | Build | Average CPU (%) | Window (s) | Method |
|---|---|---|---|---|---|
| 2026-11-29 | C7.3 | debug | 0.03 of all 12 logical cores (0.36 of one core; 0.22 CPU-s) | 61 | `node scripts/bench-window.mjs idle <exe> 60`: CPU time summed over portsleuth.exe and its WebView2 processes, from 10 s after the first rows |

Target ~0 %: met.

## Memory after 2 minutes of auto-refresh (5 s interval)

| Date | Commit | Build | Working set at start (MB) | After 2 min (MB) | Method |
|---|---|---|---|---|---|
| 2026-11-29 | C7.3 | debug | 376.3 (7 processes); JS heap 3.1 | 389.4; JS heap 3.6 | `node scripts/bench-window.mjs memory <exe> 120`: auto-refresh switched on over CDP, samples every 10 s. Working set +13 MB in the first 20 s, then 386–391 MB for the last 100 s; JS heap 2.8–4.0 MB throughout; CPU 0.69 % of one core |

Target "no growth": met (warm-up, then flat). Most of the working set is WebView2 itself.

## Installer size

| Date | Commit | Installer | Size (MB) | Installed size (MB) |
|---|---|---|---|---|
| 2026-11-29 | C9.1 | NSIS, per user, unsigned: `PortSleuth_0.1.0_x64-setup.exe` (1,551,021 bytes) | 1.48 | 4.37 (4,577,186 bytes: `portsleuth.exe` and `uninstall.exe`) |
| 2026-11-29 | C9.1 | MSI, unsigned: `PortSleuth_0.1.0_x64_en-US.msi` (2,211,840 bytes) | 2.11 | not installed |
| 2026-11-29 | F3 fix | NSIS, rebuilt with the WebView2 switches (1,551,228 bytes; app exe 4,498,432 bytes) | 1.48 | not installed |
| 2026-11-29 | F3 fix | MSI, rebuilt (2,211,840 bytes) | 2.11 | not installed |
| 2026-11-29 | v0.1.0 (`03afd29`) | NSIS, release asset (1,551,234 bytes) | 1.48 | not installed (same app as the F3 fix build) |
| 2026-11-29 | v0.1.0 (`03afd29`) | MSI, release asset (2,211,840 bytes) | 2.11 | not installed |

Both from `npm run tauri build` (release profile, LTO); the app exe alone is 4,497,920 bytes
(4.29 MB). Sizes in MiB as reported by the bundler. WebView2 is not bundled (the installer's
bootstrapper fetches it only when it is missing), so the installed size excludes it.
