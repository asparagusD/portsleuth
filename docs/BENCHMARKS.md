# PortSleuth benchmarks

Record only measured numbers (CLAUDE.md constraint 7). Each row gives the date, the commit,
the build profile (debug or release) and how it was measured. Machine details stay generic
(e.g. "8-core laptop, Windows 11"), because this repo is public.

## Scan time (`scan_listening_ports`, 20 runs)

| Date | Commit | Build | Sockets | Min (ms) | Median (ms) | Max (ms) | Method |
|---|---|---|---|---|---|---|---|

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
