//! Tauri commands: the whole IPC surface. Each one returns `Result<T, AppError>` and never
//! panics, and each needs an `allow-<name>` permission (see build.rs and capabilities/).

use crate::details;
use crate::errors::AppError;
use crate::models::{PingResponse, ProcessDetails, ScanResult};
use crate::platform;
use crate::scan;

pub mod terminate_guard;

/// Lists every listening TCP socket with its owning process. Async plus `spawn_blocking`, so
/// it never runs on the main (UI) thread; the scan itself has a 5 s budget.
#[tauri::command]
pub async fn scan_listening_ports() -> Result<ScanResult, AppError> {
    tauri::async_runtime::spawn_blocking(|| scan::scan_with_budget(platform::CurrentAdapter))
        .await
        .map_err(|e| AppError::ScanFailed {
            reason: format!("the scan worker stopped unexpectedly: {e}"),
        })?
}

/// Reads one process for the details panel (SPEC §5.4): fields, metadata status, identity and
/// a plain-language line per missing field. PID 0 is refused; a gone process is
/// `ProcessNotFound`. Read-only, and off the main thread like the scan.
#[tauri::command]
pub async fn get_process_details(pid: u32) -> Result<ProcessDetails, AppError> {
    tauri::async_runtime::spawn_blocking(move || {
        details::process_details(&platform::CurrentAdapter, pid)
    })
    .await
    .map_err(|e| AppError::Internal {
        reason: format!("the details worker stopped unexpectedly: {e}"),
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
    use crate::models::{MetadataStatus, Platform};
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
