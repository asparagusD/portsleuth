---
name: termination-safety
description: "Use for any code that terminates processes, reads process metadata, or calls the termination command in the portsleuth repo."
---

# Termination safety

Read `docs/SPEC.md` section 5.5 first. These rules apply to Rust, the IPC layer and the UI.

## The seven constraints, applied to termination

1. **Explicit only.** Termination starts from one user action on one selected row, then a
   confirmation dialog. Never from a timer, filter, refresh, search match or bulk selection.
   No "kill all", no multi-select terminate.
2. **No escalation.** Call `TerminateProcess` with the app's current rights. On
   `ERROR_ACCESS_DENIED`, report it. Never relaunch elevated, prompt UAC or retry differently.
3. **Identity and protection.** Check the identity and the protected-process list (below)
   immediately before the OS call, in Rust, not only in the UI.
4. **Narrow command.** The only entry point is a Tauri command that takes a PID plus the
   identity captured at scan time. The frontend calls it only through `src/lib/api.ts`.
   No shell, no `taskkill`, no shell plugin.
5. **No invented data.** If the start time or path is unreadable, show "Unavailable" and
   refuse to terminate when identity cannot be confirmed. Never read command lines,
   environment variables or other process memory.
6. **Local only.** No logging of process data anywhere off the machine.
7. **Proven.** Termination is "working" only after it has been run against a disposable test
   process and the result observed.

## Protected processes (always refused)

- PortSleuth's own PID.
- Any process PortSleuth started, such as its WebView2 child: PortSleuth's PID is in the
  process's parent chain. A parent counts only if it started no later than its child, so a
  reused parent PID never creates a link (`ancestors_of` in `terminate_guard.rs`).
- Any process at a higher Windows integrity level than PortSleuth (elevated while PortSleuth is
  not, or SYSTEM), or whose level cannot be read. Windows itself lets an unelevated process
  end an elevated one of the same user (C6.5 E1), so PortSleuth refuses it.
- PID 0 (System Idle Process) and PID 4 (System).
- `csrss.exe`, `wininit.exe`, `winlogon.exe`, `services.exe`, `lsass.exe` and `smss.exe`,
  when their executable is in `%SystemRoot%\System32` (case-insensitive full path compare).

## Identity check, right before terminating

1. Open the process by PID. If it no longer exists, the result is **exited**.
2. Read its creation time, executable path, parent chain and token integrity level now.
3. Compare them with the identity captured at scan time: the PID and start time must match
   exactly, and the path must match case-insensitively. Any mismatch, or an unreadable start
   time, is **identity changed**; do not terminate.
4. Check the protected list against the current values. A hit is **protected**.
5. Only then call `TerminateProcess`, keeping the window between check and call as short as possible.
6. Refresh the scan afterwards and report the outcome.

## Confirmation dialog

- Shows the process name, PID, executable path (or "Unavailable") and the port(s) it holds.
- Warns that termination is immediate: the process gets no chance to save, so unsaved work
  may be lost.
- Two buttons, Cancel and Terminate. **Cancel has the default focus**; Escape cancels.
- **Enter does not terminate.** Terminate needs a deliberate click, or Tab plus Space.
- The Terminate button uses the danger colour and says "Terminate", not "OK".

## Result messages

- **Denied:** "Windows denied access to terminate <name> (PID <pid>). PortSleuth does not
  request administrator rights. If you trust this process, end it from an elevated tool."
- **Exited:** "<name> (PID <pid>) is no longer running. The list has been refreshed."
- **Identity changed:** "PID <pid> now belongs to a different process than the one you
  selected. Nothing was terminated. The list has been refreshed."
- **Protected:** "<name> (PID <pid>) is a protected system process (or PortSleuth itself)
  and cannot be terminated." For PortSleuth itself or a process it started, the backend says
  "PortSleuth cannot terminate itself or a process it started."
- **Success:** "Terminated <name> (PID <pid>). The list has been refreshed."

## Testing

- Terminate only disposable processes that the test itself started, or ones started by
  `scripts/test-servers.mjs` (added in a later chunk).
- Never target a pre-existing process, a system process or anything owned by another user.
- Unit-test the decision logic (protected, identity changed, exited, denied) without
  terminating anything real.
