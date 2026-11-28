//! Tauri commands: the whole IPC surface. Each one returns `Result<T, AppError>` and never
//! panics, and each needs an `allow-<name>` permission (see build.rs and capabilities/).

use crate::errors::AppError;
use crate::models::PingResponse;
use crate::platform;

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
    use super::ping;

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
