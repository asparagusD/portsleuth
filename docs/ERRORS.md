# Error messages

Every error PortSleuth can show, where it appears, and what it says (C7.1). Rust writes the
message: what happened and why, when known. `src/lib/errors.ts` adds a short title and the next
step for the place it is shown. Raw OS text and codes go only in `detail`, under a collapsed
**Details** disclosure, never as the only text. Keep this table in step with `errors.rs`,
`commands/terminate.rs` and `errors.ts`.

## Where errors appear

| Place | Shows | Context in `errors.ts` |
|---|---|---|
| Table, no results yet (SPEC §6 state 6) | title as heading, message, next step, "Nothing on this computer was changed.", Details, Retry | `scan` |
| Banner over kept results (state 6) | **title.** message, next step, age of the kept results, Details, Retry | `scan` |
| Status bar | title only (error colour, `role="alert"`); title and message on hover | `scan` |
| Details panel, above the scan's values | **title.** message, next step, "The values below are from the scan.", Details | `details` |
| Details panel notice | `process_not_found` only: "This process is no longer running." with Refresh | (own notice) |
| Terminate toast | toast title, message, whether the list refreshed, Details | `terminate` |

## AppError (Rust `errors.rs`; `ipc` from `api.ts`)

| Kind | Source | Before C7.1 | After C7.1 (message) | Detail | Title (scan / details / terminate) | Next step |
|---|---|---|---|---|---|---|
| `scan_failed` | `GetExtendedTcpTable` error | Could not list listening ports: GetExtendedTcpTable (IPv4) failed with Windows error 87 | Windows did not return the list of listening ports. | GetExtendedTcpTable (IPv4) failed with Windows error 87. | Couldn’t scan listening ports | Press Retry. If it keeps failing, restart PortSleuth. |
| `scan_failed` | table grew on every try | Could not list listening ports: the IPv4 listener table kept growing; gave up after 4 tries | The list of listening ports kept changing while PortSleuth read it. | The IPv4 listener table grew on each of 4 attempts to read it. | same | same |
| `scan_failed` | malformed table | Could not list listening ports: the IPv6 listener table returned by Windows is malformed | Windows returned a list of listening ports that PortSleuth could not read. | The IPv6 listener table's row count does not fit its buffer. | same | same |
| `scan_failed` | worker could not start or stopped | Could not list listening ports: the scan worker stopped unexpectedly | The scan stopped before it finished because of an internal error in PortSleuth. | Could not start the scan worker: … / The scan worker stopped without an answer. / … stopped unexpectedly: … | same | same |
| `timeout` | 5 s budget | The scan did not finish within 5 seconds. The previous results are kept. (said even when nothing was kept) | The scan did not finish within 5 seconds, so PortSleuth stopped waiting for it. | none | The scan took too long | Windows may be busy. Wait a moment, then press Retry. |
| `scan_busy` | timed-out scan still running | An earlier scan is still running. Try again in a moment. | An earlier scan that ran too long is still finishing, so a new one was not started. | none | A scan is still finishing | Wait a few seconds, then press Retry. |
| `invalid_pid` | details for PID 0 | PID 0 does not identify a process whose details can be read. | PID 0 is a Windows placeholder, not a program, so it has no details to read. | none | No details for this PID (details) | none |
| `process_not_found` | details for a gone PID | No process with PID 18452 is running. It may have exited since the last scan. | No process with PID 18452 is running. It probably exited after the last scan. | none | Process no longer running (details; the panel shows its own notice) | Refresh to update the list. |
| `internal` | details worker crash | PortSleuth hit an internal error: the details worker stopped unexpectedly: … | PortSleuth hit an internal error while reading the process details. Nothing was changed. | The details worker stopped unexpectedly: … | Couldn’t read process details | Refresh to read them again. If it keeps happening, restart PortSleuth. |
| `internal` | terminate worker crash | PortSleuth hit an internal error: the terminate worker stopped unexpectedly: … (toast: "PortSleuth did not end …", which was not known) | PortSleuth hit an internal error while terminating the process, so it cannot tell whether the process ended. | The terminate worker stopped unexpectedly: … | Terminate result unknown | none (the toast says whether the list refreshed) |
| `not_implemented` | Linux adapter | Linux support is not implemented yet | Linux support is not available on this platform yet. | none | Not available on this platform | none |
| `ipc` | bridge failure (`api.ts`) | the raw bridge text, e.g. "Command ping not found" | PortSleuth’s window could not reach its backend. | the raw bridge text | PortSleuth’s backend did not answer (terminate toast: "PortSleuth did not end …", since the command never ran) | Restart PortSleuth. |

## Terminate outcomes (`OperationResult`, `commands/terminate.rs`)

Every refusal resolves with a message; the toast adds whether the list refreshed. Changed in C7.1:

| Outcome | Before | After | Detail |
|---|---|---|---|
| `access_denied` | … PortSleuth does not elevate itself. | … and PortSleuth does not elevate itself. To end it, use a tool running as that user or as administrator. | none |
| `failed` | Windows could not terminate node.exe (PID 18452): The handle is invalid. Nothing else was tried. | Windows could not terminate node.exe (PID 18452). Nothing else was tried. Refresh to see whether it is still running. | TerminateProcess failed: The handle is invalid. (0x80070006) |
| `already_exited` | node.exe (PID 18452) is no longer running. | node.exe (PID 18452) is no longer running, so there was nothing to terminate. | none |
| `protected` (privilege unknown) | … so it was not terminated. | … so it was not terminated. If you trust this process, end it from an elevated tool. | none |

Unchanged, already saying what, why and what to do: `terminated`, `still_exiting`,
`identity_changed`, `protected` (system, critical, self, more privileged).

## Not errors

Partial metadata stays calm (PRODUCT.md principle 4): the status-bar warning and the panel's
"Unavailable · reason" lines are expected states, not error messages, and were not changed.
