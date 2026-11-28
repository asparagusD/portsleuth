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

Target median < 300 ms: met. Debug and release are about equal, so the time is spent in Windows
calls (socket tables, process snapshot, user list), not in PortSleuth's code.

## First data after launch (process start → first rows rendered)

| Date | Commit | Build | Time (ms) | Method |
|---|---|---|---|---|

## Filter latency (250 rows, keystroke → table updated)

| Date | Commit | Build | Median (ms) | Max (ms) | Method |
|---|---|---|---|---|---|

## Idle CPU (window open, auto-refresh off)

| Date | Commit | Build | Average CPU (%) | Window (s) | Method |
|---|---|---|---|---|---|

## Memory after 2 minutes of auto-refresh (5 s interval)

| Date | Commit | Build | Working set at start (MB) | After 2 min (MB) | Method |
|---|---|---|---|---|---|

## Installer size

| Date | Commit | Installer | Size (MB) | Installed size (MB) |
|---|---|---|---|---|
