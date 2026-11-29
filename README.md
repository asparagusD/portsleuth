# PortSleuth

PortSleuth shows which programs on your Windows PC are listening on TCP ports. Each port is
listed with the process that owns it, its PID, user and executable path. When something is
holding the port you need, you can end that process, but only after you confirm it.

![The port table: six listening ports with their address, process, PID and user](docs/screenshots/results.png)

![The confirmation dialog for ending node.exe, with its PID, path, the ports it holds and a warning](docs/screenshots/terminate-dialog.png)

_Screenshots use the sample data of the browser preview (`npm run dev`), not a real machine._

## Features

- Lists every TCP socket in the listening state, IPv4 and IPv6, grouped by port and process.
- Shows the owning process: name, PID, user, parent PID, start time and executable path.
  Fields that Windows does not let PortSleuth read say "Unavailable" with the reason.
- Search by port, address, process name or PID; `:3000` matches port 3000 exactly, and
  `user:` and `path:` search those fields. Filters for common development ports and processes
  PortSleuth could not identify.
- Refresh with F5, or turn on auto-refresh (every 5 s, off at launch, paused while the window
  is minimised or a dialog is open). Ctrl+F jumps to the search; Esc clears it.
- A details panel for the selected port, and Terminate… to end its process after confirmation.
- System, dark and light themes; keyboard and screen-reader support.

## Supported platforms

| Platform | Status |
|---|---|
| Windows 11 x64 | Supported and tested |
| Windows 10 x64 | Expected to work; not tested yet |
| Linux | Planned |
| macOS | Not supported |

## Install

1. Download `PortSleuth_0.1.0_x64-setup.exe` from the
   [Releases page](https://github.com/asparagusD/portsleuth/releases).
2. Optional: check the download against `SHA256SUMS.txt` from the same release.

   ```powershell
   Get-FileHash .\PortSleuth_0.1.0_x64-setup.exe -Algorithm SHA256
   ```

3. Run the installer. It installs for your account only, into `%LOCALAPPDATA%\PortSleuth`, and
   adds PortSleuth to the Start menu. It does not ask for administrator rights.

**The installer is not code-signed.** Signing needs a paid certificate, and PortSleuth costs
nothing to build or use. Your browser or Windows SmartScreen may therefore warn about it, for
example that the publisher is unknown. If you trust this download, choose **More info**, then
**Run anyway** in SmartScreen. In a test on one Windows 11 PC with SmartScreen's default
settings, opening the downloaded installer showed no warning at all, so you may not see one.

PortSleuth needs the Microsoft Edge WebView2 runtime, which comes with Windows 11 and is
usually present on Windows 10. If it is missing, the installer downloads it from Microsoft.

To uninstall, open **Settings > Apps > Installed apps** and uninstall PortSleuth.

## Build from source

Prerequisites, on Windows 10 or 11 x64:

- [Node.js](https://nodejs.org/) 22 with npm.
- [Rust](https://rustup.rs/) through rustup. `rust-toolchain.toml` pins the version, and
  rustup installs it on the first build.
- Microsoft C++ Build Tools with the "Desktop development with C++" workload.
- The WebView2 runtime (see Install).

```powershell
npm install
```

Run the app with the real backend, with hot reload:

```powershell
npm run tauri dev
```

Build the release app and installers:

```powershell
npm run tauri build
```

The installers land in `src-tauri\target\release\bundle\nsis\` (the release installer) and
`src-tauri\target\release\bundle\msi\`. The MSI installs for all users and needs administrator
rights. The first build downloads the NSIS and WiX tools from GitHub.

Run all checks (lint, types, formatting, tests, the production build check, Rust checks and the
repository map) before a commit:

```powershell
npm run verify
```

`npm run dev` opens the interface in a browser with sample data instead of the real backend.
That sample data never ships in a release build, and `npm run verify` fails if it does.

## Permissions

PortSleuth runs with your normal user rights. It never asks for administrator rights, never
shows a UAC prompt and never restarts itself elevated.

The ports and their PIDs come from Windows' socket table, which a normal user can read in
full. For processes that run elevated, as
SYSTEM or as a service, Windows often won't let a normal program read more, so the executable
path, user and start time may show "Unavailable". The table marks such rows "Partial", and the
details panel says why each field is missing. PortSleuth never fills a gap with a guess.

Running PortSleuth as administrator would show more of those fields, but it is designed and
tested for normal user rights only.

## Safety

Ending a process loses its unsaved work, so PortSleuth makes it deliberate:

- **Always confirmed.** Terminate… opens a dialog with the process, PID, path and the ports it
  holds. Cancel has the focus, and Esc closes the dialog.
- **One process at a time.** There is no "end all", no bulk action and nothing that ends a
  process automatically or because a filter matches.
- **Identity checked again.** Right before ending a process, PortSleuth checks that the PID
  still belongs to the same program (same start time and path). If the process has exited or
  the PID now belongs to another program, it stops and refreshes the list.
- **Protected processes are never ended.** These are PortSleuth itself, any process it started
  (such as its WebView2 window), processes with higher privileges than PortSleuth, PID 0 and 4,
  and critical Windows processes (csrss, wininit, winlogon, services, lsass and smss in
  System32). For these, Terminate… is unavailable and says why.
- **No elevation.** If Windows refuses, PortSleuth explains why and does not try again with
  more rights.

## Privacy

PortSleuth works entirely on your PC. Its own code makes no network connections and has no
telemetry, analytics, accounts or cloud services: the window may only talk to PortSleuth's
backend, and the backend contains no networking code. It never reads command lines,
environment variables or other secrets of the processes it lists. The only thing it stores is
your theme choice, in the app's local storage.

The window itself is drawn by Microsoft Edge WebView2, a Windows component that PortSleuth
does not control. In testing, a WebView2 process started by PortSleuth opened one HTTPS
connection to a remote address within a few seconds of launch. It comes from Microsoft's own
code inside WebView2, not from the web page; who receives it and what it sends have not been
identified. Microsoft says that apps hosting WebView2 may send diagnostic data to Microsoft,
and that WebView2's data collection follows the Windows setting under **Settings > Privacy &
security > Diagnostics & feedback**, which apps cannot change. The connection still happened
with that setting at "required" data only.

PortSleuth also asks WebView2 not to use background networking, component updates, reporting
or pings. In testing this stopped a second connection that otherwise followed about a minute
later. These are Chromium switches that Microsoft does not support for production apps, so a
WebView2 update could make them stop working. PortSleuth's own page is not allowed to connect
anywhere but its backend.

## Known limitations

- Windows 10 has not been tested yet; all testing so far was on Windows 11 x64.
- Linux support is planned but not built.
- Only TCP sockets in the listening state are shown, not UDP or established connections.
- Auto-refresh pauses only while the window is minimised. A window hidden behind other windows
  still counts as visible and keeps refreshing.
- The message for a process that Windows refuses to end has been covered by automated tests
  only. Every process available for a real test was either ended or protected by PortSleuth.
- Reduced motion and the screen-reader output were checked at the code and accessibility-tree
  level. They were not seen with the Windows setting on or heard through Narrator.
- The Windows title bar follows the Windows theme, not the theme chosen in PortSleuth.
- The installer is unsigned, so your browser or SmartScreen may warn about it (see Install).
- Microsoft's WebView2 component opens one HTTPS connection at startup that PortSleuth cannot
  turn off, and the switches that stop its later connections are best-effort (see Privacy).

What was tested, where and how is recorded in [docs/TEST_REPORT.md](docs/TEST_REPORT.md).

## Project documents

- [docs/SPEC.md](docs/SPEC.md): the specification and definition of done.
- [docs/repo-graph/REPO_MAP.md](docs/repo-graph/REPO_MAP.md): every file and what it does.
- [docs/design/](docs/design/): product, design system and interaction notes
  ([PRODUCT.md](docs/design/PRODUCT.md), [DESIGN.md](docs/design/DESIGN.md),
  [SHAPE.md](docs/design/SHAPE.md)).
- [docs/TEST_REPORT.md](docs/TEST_REPORT.md): manual and automated test results.
- [docs/BENCHMARKS.md](docs/BENCHMARKS.md): measured scan time, startup, memory and sizes.
- [docs/ERRORS.md](docs/ERRORS.md): every error message and when it appears.
- [docs/PROGRESS.md](docs/PROGRESS.md): build progress and decisions.

## Licence

PortSleuth is released under the [MIT License](LICENSE). The fonts it bundles (Inter and
JetBrains Mono) are under the SIL Open Font License 1.1; these and the other open-source
components are listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
