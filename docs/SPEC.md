# PortSleuth --- One-Day Desktop App Build Specification

## 1. Product overview

**PortSleuth** is a lightweight desktop utility that shows which local
processes are listening on TCP ports and helps developers understand and
manage those processes.

It solves a familiar problem:

> A developer starts a local server and gets `EADDRINUSE` / "address
> already in use". PortSleuth shows what is occupying the port, how that
> process was started (where the operating system exposes that
> information), and provides a safe way to stop it.

PortSleuth should feel like a focused operating-system utility, not a
generic analytics dashboard.

### Product principles

-   **Local-first:** all inspection happens on the user's machine.
-   **No account, backend, cloud service, or API key.**
-   **No paid services or dependencies.**
-   **Safe by default:** never terminate processes automatically.
-   **Transparent:** show the PID and process details before offering a
    terminate action.
-   **Cross-platform intent:** support Windows and Linux first; keep
    macOS compatibility in mind, but do not let it derail the one-day
    MVP.
-   **Small and fast:** open quickly, refresh quickly, and use minimal
    system resources.

## 2. Target user and primary use cases

### Target users

-   Web and backend developers running local development servers.
-   Developers using Docker, databases, and multiple local services.
-   Students learning software development who encounter occupied-port
    errors.
-   Anyone who needs to identify a process bound to a local TCP port.

### Core user stories

1.  As a developer, I can see the TCP ports currently in use.
2.  As a developer, I can see the process name and PID associated with a
    listening port.
3.  As a developer, I can search or filter by port number, process name,
    or PID.
4.  As a developer, I can refresh the list without restarting the app.
5.  As a developer, I can inspect more details about a process before
    taking action.
6.  As a developer, I can request termination of a selected process
    after confirming the action.
7.  As a developer, I receive a clear explanation when the operating
    system denies access or a process exits before inspection.

## 3. One-day MVP scope

Build only the following in the first version.

### Must-have features

-   Desktop window with a clean, responsive interface.
-   List TCP listening sockets.
-   Display, where available:
    -   Local address
    -   Port
    -   Protocol (TCP)
    -   Process name
    -   PID
    -   Executable path
    -   Process owner/user
    -   Connection/listening state
-   Manual refresh button.
-   Optional auto-refresh toggle, defaulting to off or a conservative
    interval.
-   Search/filter input.
-   Process details panel or dialog.
-   Terminate-process action with an explicit confirmation dialog.
-   Clear loading, empty, permission-error, and general-error states.
-   Windows and Linux support for the core port/process listing flow.

### Explicitly out of scope for the one-day MVP

Do not implement these unless all must-have features are finished:

-   macOS-specific polish.
-   Network packet capture or deep packet inspection.
-   Firewall configuration.
-   Remote machine monitoring.
-   Cloud sync or user accounts.
-   Process tree visualization.
-   Historical analytics and long-term port usage tracking.
-   Automatic process termination.
-   Docker container management beyond displaying useful process
    metadata when readily available.
-   AI explanations or LLM integrations.
-   A complex plugin system.
-   Background daemon/service installation.

## 4. Recommended technology stack

Use a stack that supports a small native desktop application and can be
developed quickly.

  -----------------------------------------------------------------------
  Layer                   Technology              Purpose
  ----------------------- ----------------------- -----------------------
  Desktop shell           Tauri 2                 Native desktop window
                                                  and secure
                                                  frontend/backend bridge

  Frontend                React + TypeScript +    UI
                          Vite                    

  Styling                 Tailwind CSS            Fast, consistent
                                                  styling

  UI primitives           shadcn/ui where useful  Dialogs, buttons,
                                                  inputs, tables

  Native backend          Rust                    Process and socket
                                                  inspection

  Port inspection         Platform-native         Retrieve listening
                          commands or Rust        sockets and owning PIDs
                          libraries               

  Icons                   Lucide                  Consistent interface
                                                  icons

  Local state             React state             No database required
                                                  for MVP
  -----------------------------------------------------------------------

### Important implementation choice

Do not assume one command works identically on every operating system.

Implement a small platform adapter in Rust:

-   **Linux:** use `ss` for listening sockets and `ps`/`/proc` where
    appropriate for process metadata. `lsof` may be used as an optional
    fallback if installed, but must not be a hard dependency.
-   **Windows:** use PowerShell/CIM or supported Windows APIs to
    retrieve listening TCP connections and owning process IDs, then
    retrieve process metadata.
-   **macOS (later):** use `lsof` or native APIs.

Prefer structured output (for example, PowerShell objects serialized to
JSON) over parsing fragile human-readable command output wherever
possible.

Keep OS-specific logic behind a common Rust interface so the React UI
does not need to know which operating system supplied the data.

## 5. Functional requirements

### 5.1 Port discovery

The main screen must show TCP sockets in the `LISTEN` state.

For each row, show:

  Field             Description
  ----------------- ----------------------------------------------------
  Port              Local TCP port number
  Local address     For example `127.0.0.1`, `0.0.0.0`, `::1`, or `::`
  Process           Executable/process name, or "Unknown process"
  PID               Process identifier, if available
  User              Process owner, if available
  Executable path   Full path, if accessible
  State             `LISTENING`

Do not silently omit a listening socket just because process metadata is
inaccessible. Show the socket with an unknown/permission-limited process
label and explain the limitation.

Deduplicate results carefully. A process may listen on IPv4 and IPv6, or
on multiple local addresses, using the same port. Preserve distinct
bindings when they represent distinct sockets, but make the UI
understandable.

### 5.2 Refresh

-   Add a visible **Refresh** button.
-   Show a loading indicator during refresh.
-   Prevent overlapping refresh requests.
-   Show the time of the last successful refresh.
-   If refresh fails, preserve the last successful results and show an
    error message rather than replacing the list with an empty state.
-   Auto-refresh is optional. If implemented, use a modest interval (for
    example, 5 seconds) and make it user-controllable.

### 5.3 Search and filters

Provide a single search field that filters the displayed rows by:

-   Port number
-   Process name
-   PID
-   Local address

Filtering should be instant and local; it should not trigger another OS
scan.

Optional quick filters:

-   All
-   Common development ports (3000, 3001, 4000, 5000, 5173, 8000, 8080,
    5432, 3306, 6379)
-   Unknown process

Do not label a port as a development port merely because it is common.
Treat these as convenience filters only.

### 5.4 Process details

Selecting a row should reveal a details panel or dialog containing:

-   Port and local address
-   Process name
-   PID
-   Executable path
-   Owner/user
-   Parent PID, if available
-   Start time, if available
-   Any permission or metadata limitations

Some fields will not be available on every OS or for every process.
Display "Unavailable" rather than inventing values.

### 5.5 Terminate process

The user must explicitly request termination.

Before termination, show a confirmation dialog with:

-   Process name
-   PID
-   Executable path, if known
-   A warning that terminating the process may interrupt work or cause
    data loss
-   Cancel and Terminate actions

Safety rules:

1.  Never terminate a process automatically.
2.  Never terminate a process merely because its port matches a filter.
3.  Never provide a one-click "kill all" action in the MVP.
4.  Do not silently escalate privileges.
5.  If termination requires administrator/root permissions, explain that
    and let the user decide how to proceed.
6.  Re-check that the PID still refers to the expected process
    immediately before termination, where practical, to reduce PID-reuse
    risk.
7.  After termination, refresh the list and report the result.
8.  If the process has already exited, report that it is no longer
    running.
9.  Do not allow termination of PortSleuth itself.

The frontend should invoke a narrowly scoped backend command that
accepts a PID and performs validation. Do not expose arbitrary
shell-command execution to the frontend.

## 6. UI and interaction design

### Visual direction

Create a polished developer utility with a restrained dark theme by
default, while supporting system/light theme if time permits.

Design qualities:

-   Dense but readable information layout.
-   Strong typography and clear hierarchy.
-   Neutral surfaces with restrained accent colors.
-   Monospaced styling for PIDs, ports, addresses, and paths.
-   Clear status indicators.
-   Avoid unnecessary charts, gradients, decorative cards, or marketing
    sections.

### Main window layout

**Top bar** - PortSleuth icon and name - Platform indicator
(Windows/Linux) - Refresh button - Optional auto-refresh toggle -
Settings/theme control only if time permits

**Summary strip** - Number of listening sockets - Number of unique
ports - Number of processes detected - Last refreshed time

These are informational counts derived from the current scan, not
persistent analytics.

**Main table** - Port - Local address - Process - PID - User -
Actions/details

**Details area** - Opens when a row is selected. - Shows available
process metadata and the terminate action.

**Bottom/status area** - Last scan status - Permission warning, if
applicable - Current platform

### Required UI states

Design and implement:

1.  Initial loading.
2.  Successful scan with results.
3.  Successful scan with no listening ports.
4.  Search with no matching results.
5.  Partial metadata access (socket found, process details unavailable).
6.  Scan failure.
7.  Termination confirmation.
8.  Termination success.
9.  Termination failure due to permissions or process state.

## 7. Suggested data model

Use a shared serializable structure returned by the Rust backend.

``` ts
type ListeningSocket = {
  protocol: "TCP";
  localAddress: string;
  port: number;
  state: "LISTENING";
  pid: number | null;
  processName: string | null;
  executablePath: string | null;
  user: string | null;
  parentPid: number | null;
  startTime: string | null;
  metadataStatus: "available" | "partial" | "permission_denied" | "unknown";
};

type ScanResult = {
  sockets: ListeningSocket[];
  scannedAt: string;
  platform: "windows" | "linux" | "macos" | "unknown";
  warnings: string[];
};

type OperationResult = {
  success: boolean;
  message: string;
};
```

Adapt this model if Tauri command serialization requires different Rust
types, but keep the frontend contract consistent.

## 8. Suggested backend architecture

Keep the backend modular:

``` text
src-tauri/
  src/
    main.rs
    commands/
      mod.rs
      ports.rs
      processes.rs
    platform/
      mod.rs
      linux.rs
      windows.rs
      macos.rs        # optional later
    models.rs
    errors.rs
```

Suggested commands exposed to the frontend:

-   `scan_listening_ports() -> ScanResult`
-   `get_process_details(pid) -> ProcessDetails`
-   `terminate_process(pid) -> OperationResult`

The exact signatures can be adjusted to Tauri conventions.

### Backend requirements

-   Use `std::process::Command` only for specific, fixed OS commands.
-   Never interpolate arbitrary user input into shell command strings.
-   Prefer passing arguments as separate values rather than invoking a
    shell.
-   Apply timeouts or other safeguards to external command execution
    where practical.
-   Validate and normalize command output.
-   Handle missing commands gracefully.
-   Return structured errors rather than panicking.
-   Do not require administrator/root access for basic scanning if the
    OS permits unprivileged access.
-   Do not claim process ownership or executable paths when they could
    not be retrieved.

## 9. Testing plan

Test with real local services and controlled cases.

### Manual test cases

1.  Start a development server on port 3000 and confirm PortSleuth
    detects it.
2.  Start two servers on different ports and confirm both appear.
3.  Stop a server and refresh; confirm it disappears.
4.  Start a service bound to `127.0.0.1` and inspect the displayed
    address.
5.  Test an IPv6 listener if available.
6.  Search by port, PID, process name, and address.
7.  Select a process and verify its details.
8.  Terminate a disposable test server after confirmation.
9.  Attempt to inspect a process whose metadata is restricted and verify
    graceful partial results.
10. Run with no development server listening and verify the empty state.
11. Test a process that exits between scan and termination.
12. Verify PortSleuth cannot terminate itself.

Use a harmless test server, not a critical system process, when testing
termination.

### Definition of done

The MVP is complete when:

-   [ ] The app launches on the target OS.
-   [ ] It lists listening TCP ports.
-   [ ] It associates ports with PIDs where permissions allow.
-   [ ] It displays process names and available metadata.
-   [ ] Search works.
-   [ ] Refresh works and handles errors safely.
-   [ ] Process details are visible.
-   [ ] Termination requires explicit confirmation.
-   [ ] Termination is validated and reports success/failure.
-   [ ] No paid API, account, cloud service, or hosted backend is
    required.
-   [ ] The README explains installation, permissions, limitations, and
    supported operating systems.

## 10. Packaging and zero-cost constraints

The application must be buildable locally without a paid account.

-   Use open-source dependencies.
-   Do not integrate paid APIs.
-   Do not add telemetry that transmits machine/process information.
-   Do not require cloud authentication.
-   Build a local development version first.
-   Produce a Windows installer and/or Linux package only after the app
    works in development.
-   Code signing may be unavailable without paid certificates; document
    any operating-system warnings rather than purchasing certificates.

The MVP can be demonstrated locally. Hosting is unnecessary.

## 11. One-day implementation schedule

This is a time-boxed plan, not a reason to sacrifice safety.

  -----------------------------------------------------------------------
  Time                                Work
  ----------------------------------- -----------------------------------
  00:00--00:45                        Scaffold Tauri + React +
                                      TypeScript; verify native command
                                      bridge

  00:45--02:30                        Implement Linux and/or Windows
                                      listening-port discovery

  02:30--03:30                        Add process metadata and shared
                                      data model

  03:30--04:45                        Build main table, search, refresh,
                                      and summary counts

  04:45--05:45                        Build process details panel

  05:45--06:45                        Implement safe, confirmed
                                      termination

  06:45--07:45                        Test real processes, errors,
                                      permissions, and edge cases

  07:45--08:30                        Polish UI, README, and local build
                                      instructions
  -----------------------------------------------------------------------

### Scope-control rule

If time runs short, prioritize in this order:

1.  Correct port-to-process discovery.
2.  Accurate PID/process metadata.
3.  Safe termination with confirmation.
4.  Search and refresh.
5.  Visual polish.
6.  Optional auto-refresh and extra metadata.

A correct, safe utility with a simple interface is better than a
beautiful dashboard that reports incorrect process information.

## 12. Instructions for the coding agent (Claude)

Act as a senior desktop application engineer. Build PortSleuth according
to this specification.

### Working method

1.  Inspect the current repository before changing anything.
2.  If it is empty, scaffold the application using Tauri 2, React,
    TypeScript, and Vite.
3.  Confirm the target operating system with the user if it is not clear
    from the environment. Prioritize the OS the user actually uses; do
    not attempt full cross-platform support before the first working
    version.
4.  Break implementation into small milestones.
5.  After each milestone, run the relevant build, type-check, and tests.
6.  Do not claim a feature works until it has been tested.
7.  Prefer simple, maintainable code over unnecessary abstractions.
8.  Keep OS-specific code behind a platform interface.
9.  Do not add paid services, API keys, analytics, telemetry, or a cloud
    backend.
10. Do not broaden the scope beyond the one-day MVP without asking.

### Mandatory safety requirements

-   Never execute arbitrary shell commands supplied by the frontend.
-   Never terminate processes without an explicit user confirmation.
-   Never silently request or escalate privileges.
-   Validate the PID and process identity before termination where
    practical.
-   Never terminate PortSleuth itself.
-   Treat inaccessible metadata as a normal partial-result condition.
-   Do not expose environment variables, command-line secrets, or other
    sensitive process data unnecessarily.

### Final deliverables

At completion, provide:

1.  Working application source code.
2.  Instructions to install dependencies and run in development mode.
3.  Build/package instructions for the tested operating system.
4.  A README with supported platforms and known limitations.
5.  A concise list of implemented features.
6.  A test report identifying what was actually tested and what remains
    unverified.

**Start by inspecting the environment and confirming the target
operating system, then implement the smallest end-to-end working version
before polishing the UI.**
