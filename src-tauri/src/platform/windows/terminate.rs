//! Terminating one process on Windows with `TerminateProcess` (no shell, no taskkill, no
//! elevation). One handle, opened with terminate, limited-query and synchronize rights, is
//! used to read the start time and path, to run the guard, to terminate and to wait for the
//! exit. While that handle is open Windows cannot hand the PID to another process, so the
//! process that was checked is the process that is terminated.

use std::time::{Duration, UNIX_EPOCH};

use sysinfo::{Pid, ProcessRefreshKind, ProcessesToUpdate, System};
use windows::Win32::Foundation::{
    CloseHandle, E_ACCESSDENIED, ERROR_INVALID_PARAMETER, FILETIME, HANDLE, WAIT_OBJECT_0,
};
use windows::Win32::System::Threading::{
    GetProcessTimes, OpenProcess, PROCESS_ACCESS_RIGHTS, PROCESS_NAME_WIN32,
    PROCESS_QUERY_LIMITED_INFORMATION, PROCESS_SYNCHRONIZE, PROCESS_TERMINATE,
    QueryFullProcessImageNameW, TerminateProcess, WaitForSingleObject,
};
use windows::core::{HRESULT, PWSTR};

use crate::commands::terminate::EXIT_WAIT_SECONDS;
use crate::platform::TerminateOutcome;
use crate::scan::rfc3339_utc;
use crate::terminate_guard::{DenyReason, ProcessSnapshot, ancestors_of};

/// Exit code given to the terminated process.
const EXIT_CODE: u32 = 1;
/// Seconds between the Windows epoch (1601) and the Unix epoch, as sysinfo uses it.
const EPOCH_GAP_SECONDS: u64 = 11_644_473_600;

/// An open process handle, closed exactly once.
struct Handle(HANDLE);

impl Drop for Handle {
    fn drop(&mut self) {
        // SAFETY: `self.0` came from a successful OpenProcess and is closed only here.
        unsafe { CloseHandle(self.0) }.ok();
    }
}

enum Open {
    Handle(Handle),
    Gone,
    Denied,
    Failed(String),
}

fn open(pid: u32, rights: PROCESS_ACCESS_RIGHTS) -> Open {
    // SAFETY: a plain Win32 call with no pointers; a returned handle is owned by `Handle`.
    match unsafe { OpenProcess(rights, false, pid) } {
        Ok(handle) => Open::Handle(Handle(handle)),
        Err(e) if e.code() == HRESULT::from_win32(ERROR_INVALID_PARAMETER.0) => Open::Gone,
        Err(e) if e.code() == E_ACCESSDENIED => Open::Denied,
        Err(e) => Open::Failed(e.message()),
    }
}

/// Reads the process, asks `check`, and terminates only if it allows.
pub fn terminate(
    pid: u32,
    check: &dyn Fn(Option<ProcessSnapshot>) -> Result<(), DenyReason>,
) -> TerminateOutcome {
    let rights = PROCESS_TERMINATE | PROCESS_QUERY_LIMITED_INFORMATION | PROCESS_SYNCHRONIZE;
    match open(pid, rights) {
        Open::Handle(handle) => {
            if let Err(reason) = check(snapshot(pid, &handle)) {
                return TerminateOutcome::Refused(reason);
            }
            // Nothing runs between the check above and this call but the same handle.
            // SAFETY: `handle.0` is a live process handle opened with PROCESS_TERMINATE.
            if let Err(e) = unsafe { TerminateProcess(handle.0, EXIT_CODE) } {
                return if e.code() == E_ACCESSDENIED {
                    TerminateOutcome::AccessDenied
                } else {
                    TerminateOutcome::Failed(e.message())
                };
            }
            // SAFETY: `handle.0` is live and was opened with PROCESS_SYNCHRONIZE.
            match unsafe { WaitForSingleObject(handle.0, EXIT_WAIT_SECONDS * 1000) } {
                WAIT_OBJECT_0 => TerminateOutcome::Terminated,
                _ => TerminateOutcome::StillExiting,
            }
        }
        Open::Gone => {
            TerminateOutcome::Refused(check(None).err().unwrap_or(DenyReason::AlreadyExited))
        }
        Open::Denied => denied(pid, check),
        Open::Failed(reason) => TerminateOutcome::Failed(reason),
    }
}

/// Windows refused the terminate right. A query-only handle, if Windows grants one, is used
/// only to pick the accurate message (exited, changed, protected); it never terminates.
fn denied(
    pid: u32,
    check: &dyn Fn(Option<ProcessSnapshot>) -> Result<(), DenyReason>,
) -> TerminateOutcome {
    let current = match open(pid, PROCESS_QUERY_LIMITED_INFORMATION | PROCESS_SYNCHRONIZE) {
        Open::Handle(handle) => snapshot(pid, &handle),
        Open::Gone => None,
        Open::Denied | Open::Failed(_) => return TerminateOutcome::AccessDenied,
    };
    match check(current) {
        Err(reason) => TerminateOutcome::Refused(reason),
        Ok(()) => TerminateOutcome::AccessDenied,
    }
}

/// The process as the handle shows it now; `None` once it has exited (a handle can outlive
/// the process it names).
fn snapshot(pid: u32, handle: &Handle) -> Option<ProcessSnapshot> {
    // SAFETY: `handle.0` is live and was opened with PROCESS_SYNCHRONIZE; 0 ms never blocks.
    if unsafe { WaitForSingleObject(handle.0, 0) } == WAIT_OBJECT_0 {
        return None;
    }
    Some(ProcessSnapshot {
        pid,
        start_time: start_time(handle),
        exe_path: exe_path(handle),
        ancestors: ancestors(pid),
    })
}

/// The process's parents, read from the process list (parent PID and start time only; no
/// other field is requested). If sysinfo cannot start, the chain is empty; the scan then has no
/// identities either, so the UI offers no Terminate at all.
fn ancestors(pid: u32) -> Vec<u32> {
    let Ok(mut system) = System::new() else {
        return Vec::new();
    };
    system.refresh_processes_specifics(ProcessesToUpdate::All, true, ProcessRefreshKind::nothing());
    ancestors_of(pid, &|p| {
        let process = system.process(Pid::from_u32(p))?;
        Some((process.parent().map(Pid::as_u32), process.start_time()))
    })
}

/// Creation time to the second, with sysinfo's conversion, so it equals the scan's value.
fn start_time(handle: &Handle) -> Option<String> {
    let mut created = FILETIME::default();
    let (mut exited, mut kernel, mut user) = Default::default();
    // SAFETY: four valid FILETIME out-pointers; `handle.0` has limited-query rights.
    unsafe { GetProcessTimes(handle.0, &mut created, &mut exited, &mut kernel, &mut user) }.ok()?;
    let ticks = (u64::from(created.dwHighDateTime) << 32) | u64::from(created.dwLowDateTime);
    let secs = (ticks / 10_000_000).checked_sub(EPOCH_GAP_SECONDS)?;
    (secs != 0).then(|| rfc3339_utc(UNIX_EPOCH + Duration::from_secs(secs)))
}

/// Full Win32 path of the executable.
fn exe_path(handle: &Handle) -> Option<String> {
    let mut buffer = vec![0u16; 32_768];
    let mut len = u32::try_from(buffer.len()).ok()?;
    // SAFETY: `buffer` holds `len` u16s and outlives the call; Windows writes at most `len`.
    unsafe {
        QueryFullProcessImageNameW(
            handle.0,
            PROCESS_NAME_WIN32,
            PWSTR(buffer.as_mut_ptr()),
            &mut len,
        )
    }
    .ok()?;
    let path = String::from_utf16_lossy(buffer.get(..usize::try_from(len).ok()?)?);
    (!path.is_empty()).then_some(path)
}
