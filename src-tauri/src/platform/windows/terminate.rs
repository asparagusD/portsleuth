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
use windows::Win32::Security::{
    GetSidSubAuthority, GetSidSubAuthorityCount, GetTokenInformation, TOKEN_MANDATORY_LABEL,
    TOKEN_QUERY, TokenIntegrityLevel,
};
use windows::Win32::System::Threading::{
    GetCurrentProcess, GetProcessTimes, OpenProcess, OpenProcessToken, PROCESS_ACCESS_RIGHTS,
    PROCESS_NAME_WIN32, PROCESS_QUERY_LIMITED_INFORMATION, PROCESS_SYNCHRONIZE, PROCESS_TERMINATE,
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
        Err(e) => Open::Failed(os_detail("OpenProcess", &e)),
    }
}

/// The Windows call, its message and its HRESULT, for the "Details" disclosure (C7.1).
fn os_detail(call: &str, e: &windows::core::Error) -> String {
    // HRESULT bits shown as Windows tools print them (0x80070005).
    format!(
        "{call} failed: {} ({:#010X})",
        e.message().trim(),
        e.code().0 as u32
    )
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
                    TerminateOutcome::Failed(os_detail("TerminateProcess", &e))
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
        // Windows already refused, so nothing could be terminated either way; "access denied"
        // says more than "could not compare privileges" (often unreadable for other accounts).
        Err(DenyReason::PrivilegeUnknown) | Ok(()) => TerminateOutcome::AccessDenied,
        Err(reason) => TerminateOutcome::Refused(reason),
    }
}

/// The process as `terminate` would see it, read with a query-only handle (no terminate
/// right is requested), for the details panel's tier. When Windows refuses even that handle,
/// only the parent chain can be read; the identity then stays unreadable.
pub fn read_snapshot(pid: u32) -> Option<ProcessSnapshot> {
    match open(pid, PROCESS_QUERY_LIMITED_INFORMATION | PROCESS_SYNCHRONIZE) {
        Open::Handle(handle) => snapshot(pid, &handle),
        Open::Gone => None,
        Open::Denied | Open::Failed(_) => Some(ProcessSnapshot {
            pid,
            start_time: None,
            exe_path: None,
            ancestors: ancestors(pid),
            more_privileged: None,
        }),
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
        more_privileged: more_privileged(handle),
    })
}

/// Whether the process runs at a higher integrity level than PortSleuth (elevated while
/// PortSleuth is not, or SYSTEM); None when either level cannot be read.
fn more_privileged(handle: &Handle) -> Option<bool> {
    // SAFETY: GetCurrentProcess returns a pseudo-handle that needs no closing.
    let own = integrity_rid(unsafe { GetCurrentProcess() });
    compare_levels(integrity_rid(handle.0), own)
}

/// Strictly higher counts; the same level never does.
fn compare_levels(target: Option<u32>, own: Option<u32>) -> Option<bool> {
    Some(target? > own?)
}

/// The mandatory integrity level of a process's token, as its RID (0x2000 medium, 0x3000 high,
/// 0x4000 system). Needs only limited-query rights on the process and query on its token.
fn integrity_rid(process: HANDLE) -> Option<u32> {
    let mut raw = HANDLE::default();
    // SAFETY: `process` is a live process handle; `raw` is a valid out-pointer.
    unsafe { OpenProcessToken(process, TOKEN_QUERY, &mut raw) }.ok()?;
    let token = Handle(raw);
    let mut len = 0u32;
    // SAFETY: a size query with no buffer; it fails with ERROR_INSUFFICIENT_BUFFER by design.
    let _ = unsafe { GetTokenInformation(token.0, TokenIntegrityLevel, None, 0, &mut len) };
    if len == 0 {
        return None;
    }
    // u64 elements keep the buffer aligned for the pointer inside TOKEN_MANDATORY_LABEL.
    let mut buffer = vec![0u64; usize::try_from(len).ok()?.div_ceil(8)];
    // SAFETY: `buffer` holds at least `len` bytes and outlives the call.
    unsafe {
        GetTokenInformation(
            token.0,
            TokenIntegrityLevel,
            Some(buffer.as_mut_ptr().cast()),
            len,
            &mut len,
        )
    }
    .ok()?;
    // SAFETY: on success the buffer starts with a TOKEN_MANDATORY_LABEL whose SID points into
    // the same buffer, which stays alive until the end of this function.
    unsafe {
        let label = &*buffer.as_ptr().cast::<TOKEN_MANDATORY_LABEL>();
        let count = *GetSidSubAuthorityCount(label.Label.Sid);
        if count == 0 {
            return None;
        }
        Some(*GetSidSubAuthority(label.Label.Sid, u32::from(count) - 1))
    }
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

#[cfg(test)]
mod tests {
    use super::*;
    use std::process::{Command, Stdio};

    const MEDIUM_RID: u32 = 0x2000;
    const HIGH_RID: u32 = 0x3000;
    const SYSTEM_RID: u32 = 0x4000;

    #[test]
    fn our_own_integrity_level_is_readable_and_at_least_medium() {
        // SAFETY: GetCurrentProcess returns a pseudo-handle that needs no closing.
        let me = integrity_rid(unsafe { GetCurrentProcess() }).expect("our own token is readable");
        assert!(me >= MEDIUM_RID, "integrity RID {me:#x}");
    }

    #[test]
    fn a_child_we_started_is_not_more_privileged_than_us() {
        let mut child = Command::new("node")
            .args(["-e", "setTimeout(()=>{},60000)"])
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .spawn()
            .expect("node is on PATH");
        let pid = child.id();
        let verdict = match open(pid, PROCESS_QUERY_LIMITED_INFORMATION) {
            Open::Handle(handle) => more_privileged(&handle),
            _ => panic!("our own child can be opened"),
        };
        let _ = child.kill();
        let _ = child.wait();
        assert_eq!(verdict, Some(false));
    }

    #[test]
    fn only_a_strictly_higher_level_counts_as_more_privileged() {
        assert_eq!(compare_levels(Some(HIGH_RID), Some(MEDIUM_RID)), Some(true));
        assert_eq!(compare_levels(Some(SYSTEM_RID), Some(HIGH_RID)), Some(true));
        assert_eq!(
            compare_levels(Some(MEDIUM_RID), Some(MEDIUM_RID)),
            Some(false)
        );
        assert_eq!(compare_levels(Some(HIGH_RID), Some(HIGH_RID)), Some(false));
        assert_eq!(
            compare_levels(Some(MEDIUM_RID), Some(HIGH_RID)),
            Some(false)
        );
        assert_eq!(compare_levels(None, Some(MEDIUM_RID)), None);
        assert_eq!(compare_levels(Some(MEDIUM_RID), None), None);
    }
}
