//! The one error type every Tauri command returns.

use serde::ser::{Serialize, SerializeStruct, Serializer};

/// Errors sent to the frontend as `{ "kind": "<snake_case>", "message": "<text>" }`.
/// `kind` is stable for the UI to branch on; `message` is the human-readable text.
#[derive(Debug, thiserror::Error)]
pub enum AppError {
    /// The current platform adapter does not support this yet.
    #[error("{feature} is not implemented yet")]
    NotImplemented { feature: &'static str },
    /// The OS could not list listening sockets; earlier results stay on screen (SPEC §5.2).
    #[error("Could not list listening ports: {reason}")]
    ScanFailed { reason: String },
    /// The scan ran past its time budget; the UI keeps its last good list.
    #[error("The scan did not finish within {seconds} seconds. The previous results are kept.")]
    Timeout { seconds: u64 },
    /// A scan that timed out is still running, so a new one is not started on top of it.
    #[error("An earlier scan is still running. Try again in a moment.")]
    ScanBusy,
    /// A PID that cannot name a process with details (0 is the System Idle placeholder).
    #[error("PID {pid} does not identify a process whose details can be read.")]
    InvalidPid { pid: u32 },
    /// No process with this PID is running; it may have exited since the last scan.
    #[error("No process with PID {pid} is running. It may have exited since the last scan.")]
    ProcessNotFound { pid: u32 },
    /// A background worker stopped unexpectedly (a panic; release builds abort instead).
    #[error("PortSleuth hit an internal error: {reason}")]
    Internal { reason: String },
}

impl AppError {
    /// Stable machine-readable name, mirrored by `AppErrorKind` in `src/lib/types.ts`.
    pub fn kind(&self) -> &'static str {
        match self {
            Self::NotImplemented { .. } => "not_implemented",
            Self::ScanFailed { .. } => "scan_failed",
            Self::Timeout { .. } => "timeout",
            Self::ScanBusy => "scan_busy",
            Self::InvalidPid { .. } => "invalid_pid",
            Self::ProcessNotFound { .. } => "process_not_found",
            Self::Internal { .. } => "internal",
        }
    }
}

impl Serialize for AppError {
    fn serialize<S: Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        let mut out = serializer.serialize_struct("AppError", 2)?;
        out.serialize_field("kind", self.kind())?;
        out.serialize_field("message", &self.to_string())?;
        out.end()
    }
}

#[cfg(test)]
mod tests {
    use super::AppError;

    #[test]
    fn not_implemented_serializes_to_exact_kind_and_message() {
        let err = AppError::NotImplemented {
            feature: "Linux support",
        };
        assert_eq!(
            serde_json::to_string(&err).unwrap(),
            r#"{"kind":"not_implemented","message":"Linux support is not implemented yet"}"#
        );
    }

    #[test]
    fn timeout_and_scan_busy_serialize_to_exact_kind_and_message() {
        let timeout = AppError::Timeout { seconds: 5 };
        assert_eq!(
            serde_json::to_string(&timeout).unwrap(),
            r#"{"kind":"timeout","message":"The scan did not finish within 5 seconds. The previous results are kept."}"#
        );
        assert_eq!(
            serde_json::to_string(&AppError::ScanBusy).unwrap(),
            r#"{"kind":"scan_busy","message":"An earlier scan is still running. Try again in a moment."}"#
        );
    }

    #[test]
    fn scan_failed_serializes_to_exact_kind_and_message() {
        let err = AppError::ScanFailed {
            reason: "GetExtendedTcpTable returned 87".to_owned(),
        };
        assert_eq!(
            serde_json::to_string(&err).unwrap(),
            r#"{"kind":"scan_failed","message":"Could not list listening ports: GetExtendedTcpTable returned 87"}"#
        );
    }

    #[test]
    fn details_errors_serialize_to_exact_kind_and_message() {
        assert_eq!(
            serde_json::to_string(&AppError::InvalidPid { pid: 0 }).unwrap(),
            r#"{"kind":"invalid_pid","message":"PID 0 does not identify a process whose details can be read."}"#
        );
        assert_eq!(
            serde_json::to_string(&AppError::ProcessNotFound { pid: 18452 }).unwrap(),
            r#"{"kind":"process_not_found","message":"No process with PID 18452 is running. It may have exited since the last scan."}"#
        );
        let internal = AppError::Internal {
            reason: "worker stopped".to_owned(),
        };
        assert_eq!(internal.kind(), "internal");
    }
}
