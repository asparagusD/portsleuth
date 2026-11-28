//! Process metadata for the PIDs found in the socket tables. sysinfo refreshes only those
//! PIDs, with only the executable path and owner on top of what it always reads (name,
//! parent PID, start time). Command lines, environment, working directory and process
//! memory are never requested (CLAUDE.md constraint 5; guarded by security_baseline.rs).
//!
//! Without admin rights, Windows hides the owner and path of service processes (SYSTEM,
//! LOCAL SERVICE, NETWORK SERVICE): their token cannot be opened, and the session manager's
//! process list (`WTSEnumerateProcessesExW`) gives no owner SID for session 0 either
//! (measured in C2.3, docs/DEBUG_LOG.md). Those fields stay unreadable rather than guessed.

use std::collections::HashMap;

use sysinfo::{Pid, ProcessRefreshKind, ProcessesToUpdate, System, UpdateKind, Users};
use windows::Win32::Foundation::{CloseHandle, E_ACCESSDENIED};
use windows::Win32::System::Threading::{OpenProcess, PROCESS_QUERY_LIMITED_INFORMATION};

use crate::platform::ProcessFacts;

/// Facts for each PID that is still running. A PID that is gone is left out of the map.
pub fn process_metadata(pids: &[u32]) -> HashMap<u32, ProcessFacts> {
    let Ok(mut system) = System::new() else {
        // sysinfo could not start: report every process as present with nothing read
        // (partial), rather than claiming they exited.
        return pids
            .iter()
            .map(|&pid| (pid, ProcessFacts::default()))
            .collect();
    };
    let wanted: Vec<Pid> = pids.iter().copied().map(Pid::from_u32).collect();
    let kind = ProcessRefreshKind::nothing()
        .with_exe(UpdateKind::Always)
        .with_user(UpdateKind::Always);
    system.refresh_processes_specifics(ProcessesToUpdate::Some(&wanted), true, kind);
    // Local accounts (NetUserEnum). Every owner SID readable without admin rights resolved
    // through this list in the C2.3 measurement.
    let users = Users::new_with_refreshed_list().ok();

    pids.iter()
        .filter_map(|&pid| {
            let process = system.process(Pid::from_u32(pid))?;
            let user = process
                .user_id()
                .and_then(|uid| users.as_ref()?.get_user_by_id(uid))
                .map(|u| u.name().to_owned());
            let exe_path = process.exe().map(|p| p.to_string_lossy().into_owned());
            let access_denied = (exe_path.is_none() || user.is_none()) && open_is_denied(pid);
            Some((
                pid,
                ProcessFacts {
                    name: Some(process.name().to_string_lossy().into_owned()),
                    exe_path,
                    user,
                    parent_pid: process.parent().map(Pid::as_u32),
                    start_time: Some(process.start_time()),
                    access_denied,
                },
            ))
        })
        .collect()
}

/// True only when Windows answers ERROR_ACCESS_DENIED to the most limited query right, so
/// "permission denied" is something the OS said, not a guess.
fn open_is_denied(pid: u32) -> bool {
    // SAFETY: a plain Win32 call with no pointers; a returned handle is closed right away.
    match unsafe { OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) } {
        Ok(handle) => {
            // SAFETY: `handle` was just returned by OpenProcess and is closed exactly once.
            unsafe { CloseHandle(handle) }.ok();
            false
        }
        Err(err) => err.code() == E_ACCESSDENIED,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn our_own_process_is_fully_readable() {
        let me = std::process::id();
        let facts = process_metadata(&[me]);
        let ours = facts.get(&me).expect("our own process is found");
        assert!(ours.exe_path.is_some() && ours.user.is_some() && ours.name.is_some());
        assert!(!ours.access_denied);
        let now = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_secs();
        let started = ours.start_time.expect("start time");
        assert!(
            started <= now && now - started < 3600,
            "started {started}, now {now}"
        );
    }

    #[test]
    fn a_pid_that_does_not_exist_is_left_out() {
        // PIDs are multiples of 4 on Windows, so an odd value never names a process.
        assert!(process_metadata(&[4_294_967_293]).is_empty());
    }

    #[test]
    fn opening_our_own_process_is_not_denied() {
        assert!(!open_is_denied(std::process::id()));
    }
}
