//! Tauri commands: the whole IPC surface. Each one returns `Result<T, AppError>` and never
//! panics, and each needs an `allow-<name>` permission (see build.rs and capabilities/).

use crate::errors::AppError;
use crate::models::{PingResponse, ScanResult};
use crate::platform;
use crate::scan;

/// Lists every listening TCP socket with its owning PID. Async plus `spawn_blocking`, so
/// the OS calls never run on the main (UI) thread.
#[tauri::command]
pub async fn scan_listening_ports() -> Result<ScanResult, AppError> {
    tauri::async_runtime::spawn_blocking(|| scan::scan(&platform::CurrentAdapter))
        .await
        .map_err(|e| AppError::ScanFailed {
            reason: format!("the scan worker stopped unexpectedly: {e}"),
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

#[cfg(all(test, windows))]
mod tests {
    use super::{ping, scan_listening_ports};
    use crate::models::Platform;
    use std::net::TcpListener;

    #[test]
    fn scan_command_returns_our_listener_from_a_worker_thread() {
        let listener = TcpListener::bind("127.0.0.1:0").expect("bind 127.0.0.1:0");
        let port = listener.local_addr().unwrap().port();
        let result = tauri::async_runtime::block_on(scan_listening_ports()).expect("scan");
        assert_eq!(result.platform, Platform::Windows);
        assert!(
            result
                .sockets
                .iter()
                .any(|s| s.port == port && s.pid == Some(std::process::id()))
        );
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
