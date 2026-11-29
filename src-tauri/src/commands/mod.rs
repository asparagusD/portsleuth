//! Tauri commands: the whole IPC surface. Each one returns `Result<T, AppError>` and never
//! panics, and each needs an `allow-<name>` permission (see build.rs and capabilities/).

use crate::details;
use crate::errors::{AppError, ScanProblem, Task};
use crate::models::{OperationResult, PingResponse, ProcessDetails, ProcessIdentity, ScanResult};
use crate::platform;
use crate::scan;

pub mod terminate;
pub mod terminate_guard;

/// Lists every listening TCP socket with its owning process. Async plus `spawn_blocking`, so
/// it never runs on the main (UI) thread; the scan itself has a 5 s budget.
#[tauri::command]
pub async fn scan_listening_ports() -> Result<ScanResult, AppError> {
    tauri::async_runtime::spawn_blocking(|| scan::scan_with_budget(platform::CurrentAdapter))
        .await
        .map_err(|e| AppError::ScanFailed {
            problem: ScanProblem::Stopped,
            detail: format!("The scan worker stopped unexpectedly: {e}"),
        })?
}

/// Reads one process for the details panel (SPEC §5.4): fields, metadata status, identity,
/// a plain-language line per missing field and the termination tier. PID 0 is refused; a gone
/// process is `ProcessNotFound`. Read-only, and off the main thread like the scan.
#[tauri::command]
pub async fn get_process_details(pid: u32) -> Result<ProcessDetails, AppError> {
    tauri::async_runtime::spawn_blocking(move || {
        details::process_details(&platform::CurrentAdapter, pid, std::process::id())
    })
    .await
    .map_err(|e| AppError::Internal {
        task: Task::Details,
        detail: format!("The details worker stopped unexpectedly: {e}"),
    })?
}

/// Terminates one process the user confirmed (SPEC §5.5). Takes only the PID and the identity
/// captured at scan time; the process is re-read and checked right before `TerminateProcess`,
/// with no shell, no retry and no elevation. Off the main thread: it waits up to 2 s for exit.
#[tauri::command]
pub async fn terminate_process(
    pid: u32,
    expected: ProcessIdentity,
) -> Result<OperationResult, AppError> {
    tauri::async_runtime::spawn_blocking(move || {
        terminate::terminate_process(
            &platform::CurrentAdapter,
            pid,
            &expected,
            std::process::id(),
        )
    })
    .await
    .map_err(|e| AppError::Internal {
        task: Task::Terminate,
        detail: format!("The terminate worker stopped unexpectedly: {e}"),
    })?
}

/// Checks the bridge end to end and reports which backend answered.
#[tauri::command]
pub fn ping() -> Result<PingResponse, AppError> {
    platform::current::ensure_supported()?;
    Ok(PingResponse {
        ok: true,
        platform: platform::current::NAME,
        version: env!("CARGO_PKG_VERSION"),
    })
}

/// Whether the main window is minimised. Auto-refresh asks before each automatic scan and
/// skips it while this is true: WebView2 does not set `document.visibilityState` to hidden on
/// minimise (C4.6, DEBUG_LOG), so the page cannot tell by itself. Read-only; no core window
/// permission is needed because the window is queried here, in Rust.
#[tauri::command]
pub fn is_main_window_minimized(window: tauri::WebviewWindow) -> bool {
    minimized_answer(window.is_minimized())
}

/// An error from the window query counts as "not minimised", so auto-refresh never stops on a
/// guess; the worst case is a scan that was not needed.
fn minimized_answer(result: tauri::Result<bool>) -> bool {
    result.unwrap_or_else(|err| {
        log::debug!("is_minimized failed: {err}");
        false
    })
}

#[cfg(test)]
mod window_tests {
    use super::minimized_answer;

    #[test]
    fn a_window_query_error_counts_as_not_minimized() {
        assert!(minimized_answer(Ok(true)));
        assert!(!minimized_answer(Ok(false)));
        // Fail open: auto-refresh keeps working rather than stopping on a guess.
        assert!(!minimized_answer(Err(tauri::Error::WindowNotFound)));
    }
}

#[cfg(all(test, windows))]
mod tests {
    use super::{get_process_details, ping, scan_listening_ports};
    use crate::models::{MetadataStatus, Platform, TerminationTier};
    use std::net::TcpListener;

    #[test]
    fn scan_command_returns_our_listener_with_our_own_metadata() {
        let listener = TcpListener::bind("127.0.0.1:0").expect("bind 127.0.0.1:0");
        let port = listener.local_addr().unwrap().port();
        let result = tauri::async_runtime::block_on(scan_listening_ports()).expect("scan");
        assert_eq!(result.platform, Platform::Windows);
        let row = result
            .sockets
            .iter()
            .find(|s| s.port == port && s.local_address == "127.0.0.1")
            .expect("our listener is in the scan");

        let me = std::process::id();
        let exe = std::env::current_exe().unwrap();
        let exe_name = exe.file_name().unwrap().to_string_lossy();
        assert_eq!(row.pid, Some(me));
        assert_eq!(row.process_name.as_deref(), Some(exe_name.as_ref()));
        assert!(
            row.executable_path
                .as_deref()
                .is_some_and(|p| p.eq_ignore_ascii_case(&exe.to_string_lossy())),
            "{:?} vs {exe:?}",
            row.executable_path
        );
        assert!(row.user.is_some(), "our own user name is readable");
        assert!(row.parent_pid.is_some());
        assert_eq!(row.metadata_status, MetadataStatus::Available);
        let identity = row.process_identity.as_ref().expect("identity");
        assert_eq!(identity.pid, me);
        assert_eq!(Some(&identity.start_time), row.start_time.as_ref());
    }

    #[test]
    fn details_command_reads_our_own_process_fully() {
        let me = std::process::id();
        let d = tauri::async_runtime::block_on(get_process_details(me)).expect("details");
        let exe = std::env::current_exe().unwrap();
        assert_eq!(d.pid, me);
        assert!(
            d.executable_path
                .as_deref()
                .is_some_and(|p| p.eq_ignore_ascii_case(&exe.to_string_lossy()))
        );
        assert!(d.process_name.is_some() && d.user.is_some() && d.parent_pid.is_some());
        assert_eq!(d.metadata_status, MetadataStatus::Available);
        assert_eq!(d.limitations, Vec::<String>::new());
        let identity = d.process_identity.expect("identity");
        assert_eq!(Some(&identity.start_time), d.start_time.as_ref());
        // The real Windows read: the panel never offers to terminate PortSleuth itself.
        assert_eq!(d.termination, TerminationTier::PortsleuthProcess);
    }

    #[test]
    fn details_command_protects_a_process_portsleuth_started() {
        // A process this test starts is PortSleuth's child here, so it is protected, just as
        // PortSleuth's own WebView2 child is in the app.
        let mut child = std::process::Command::new("node")
            .args(["-e", "setTimeout(()=>{},60000)"])
            .stdin(std::process::Stdio::null())
            .stdout(std::process::Stdio::null())
            .stderr(std::process::Stdio::null())
            .spawn()
            .expect("node is on PATH");
        let d = tauri::async_runtime::block_on(get_process_details(child.id()));
        let _ = child.kill();
        let _ = child.wait();
        assert_eq!(
            d.expect("details").termination,
            TerminationTier::PortsleuthProcess
        );
    }

    #[test]
    fn details_command_refuses_pid_zero_and_reports_a_missing_pid() {
        let zero = tauri::async_runtime::block_on(get_process_details(0)).unwrap_err();
        assert_eq!(zero.kind(), "invalid_pid");
        // PIDs are multiples of 4 on Windows, so an odd value never names a process.
        let gone = tauri::async_runtime::block_on(get_process_details(4_294_967_293)).unwrap_err();
        assert_eq!(gone.kind(), "process_not_found");
    }

    #[test]
    fn ping_reports_windows_and_crate_version() {
        let json = serde_json::to_string(&ping().unwrap()).unwrap();
        assert_eq!(
            json,
            format!(
                r#"{{"ok":true,"platform":"windows","version":"{}"}}"#,
                env!("CARGO_PKG_VERSION")
            )
        );
    }
}

/// The terminate command against real processes. Each test starts its own disposable Node
/// listener (CI installs Node 22) and never touches any other process (termination-safety).
#[cfg(all(test, windows))]
mod terminate_tests {
    use super::terminate_process;
    use crate::models::ProcessIdentity;
    use crate::platform::{CurrentAdapter, PlatformAdapter, ProcessFacts};
    use crate::scan::rfc3339_utc;
    use std::process::{Child, Command, Stdio};
    use std::time::{Duration, UNIX_EPOCH};

    /// A child this test started; killed and reaped on drop, whatever the test did.
    struct Disposable(Child);

    impl Drop for Disposable {
        fn drop(&mut self) {
            let _ = self.0.kill();
            let _ = self.0.wait();
        }
    }

    impl Disposable {
        fn listener() -> Self {
            let child = Command::new("node")
                .args([
                    "-e",
                    "require('net').createServer().listen(0,'127.0.0.1');setTimeout(()=>{},60000)",
                ])
                .stdin(Stdio::null())
                .stdout(Stdio::null())
                .stderr(Stdio::null())
                .spawn()
                .expect("node is on PATH");
            Self(child)
        }

        fn pid(&self) -> u32 {
            self.0.id()
        }

        fn is_running(&mut self) -> bool {
            self.0.try_wait().expect("try_wait").is_none()
        }

        /// The identity exactly as a scan would capture it (sysinfo metadata).
        fn scanned_identity(&self) -> ProcessIdentity {
            let pid = self.pid();
            let facts = CurrentAdapter
                .process_metadata(&[pid])
                .remove(&pid)
                .map(ProcessFacts::normalized)
                .expect("our child is readable");
            let start = facts
                .start_time
                .map(|s| rfc3339_utc(UNIX_EPOCH + Duration::from_secs(s)));
            ProcessIdentity::from_parts(Some(pid), start.as_deref(), facts.exe_path.as_deref())
                .expect("our own child has a full identity")
        }
    }

    /// "PortSleuth" for the tests that must be allowed to end their child: an odd PID never names
    /// a Windows process, so it is in no ancestor chain. Every child below is a child of this
    /// test process, which the real command protects as PortSleuth's own (see the last test).
    const NOT_AN_ANCESTOR: u32 = 4_294_967_293;

    /// The full terminate flow on the real platform, with `NOT_AN_ANCESTOR` as PortSleuth.
    fn terminate(pid: u32, expected: ProcessIdentity) -> crate::models::OperationResult {
        super::terminate::terminate_process(&CurrentAdapter, pid, &expected, NOT_AN_ANCESTOR)
            .expect("no AppError")
    }

    /// The real command, where PortSleuth is this test process.
    fn terminate_command(pid: u32, expected: ProcessIdentity) -> crate::models::OperationResult {
        tauri::async_runtime::block_on(terminate_process(pid, expected)).expect("no AppError")
    }

    #[test]
    fn terminates_a_disposable_child_and_confirms_it_is_gone() {
        let mut child = Disposable::listener();
        let identity = child.scanned_identity();
        let result = terminate(child.pid(), identity);
        assert!(result.success, "{}", result.message);
        assert_eq!(
            result.message,
            format!("Terminated node.exe (PID {}).", child.pid())
        );
        // The command waited for exit, so the child is already gone.
        assert!(!child.is_running());
    }

    #[test]
    fn a_wrong_start_time_is_refused_and_the_child_keeps_running() {
        let mut child = Disposable::listener();
        let mut identity = child.scanned_identity();
        identity.start_time = "2000-01-01T00:00:00Z".to_owned();
        let result = terminate(child.pid(), identity);
        assert!(!result.success);
        assert!(
            result
                .message
                .contains("now belongs to a different process"),
            "{}",
            result.message
        );
        assert!(child.is_running());
    }

    #[test]
    fn a_wrong_path_is_refused_and_the_child_keeps_running() {
        let mut child = Disposable::listener();
        let mut identity = child.scanned_identity();
        identity.exe_path = r"C:\Program Files\other\node.exe".to_owned();
        let result = terminate(child.pid(), identity);
        assert!(
            result
                .message
                .contains("now belongs to a different process")
        );
        assert!(child.is_running());
    }

    #[test]
    fn a_child_that_already_exited_is_reported_gone() {
        let mut child = Disposable::listener();
        let identity = child.scanned_identity();
        child.0.kill().expect("kill our own child");
        child.0.wait().expect("reap our own child");
        // std's Child still holds its handle, so the PID cannot be reused yet.
        let result = terminate(child.pid(), identity);
        assert!(!result.success);
        assert_eq!(
            result.message,
            format!(
                "node.exe (PID {}) is no longer running, so there was nothing to terminate.",
                child.pid()
            )
        );
    }

    #[test]
    fn portsleuth_never_terminates_itself() {
        let me = std::process::id();
        let identity = ProcessIdentity {
            pid: me,
            start_time: "2026-11-29T08:14:03Z".to_owned(),
            exe_path: std::env::current_exe()
                .unwrap()
                .to_string_lossy()
                .into_owned(),
        };
        let result = terminate_command(me, identity);
        assert_eq!(
            result.message,
            "PortSleuth cannot terminate itself or a process it started."
        );
    }

    #[test]
    fn a_process_portsleuth_started_is_refused_and_keeps_running() {
        // Like PortSleuth's WebView2 child: started by the process the command runs in.
        let mut child = Disposable::listener();
        let identity = child.scanned_identity();
        let result = terminate_command(child.pid(), identity);
        assert!(!result.success);
        assert_eq!(result.outcome, crate::models::Outcome::Protected);
        assert_eq!(
            result.message,
            "PortSleuth cannot terminate itself or a process it started."
        );
        assert!(child.is_running());
    }
}
