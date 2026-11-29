//! The one error type every Tauri command returns.

use serde::ser::{Serialize, SerializeStruct, Serializer};

/// Why a scan failed, in words a user can act on. The OS function and code that caused it go
/// in `AppError::ScanFailed::detail`, never in the message (C7.1).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ScanProblem {
    /// `GetExtendedTcpTable` returned an error code.
    WindowsRefused,
    /// The listener table grew on every attempt to size the buffer for it.
    KeptChanging,
    /// The table Windows returned does not fit its own row count.
    Unreadable,
    /// The scan worker could not start or stopped without an answer.
    Stopped,
}

impl ScanProblem {
    fn message(self) -> &'static str {
        match self {
            Self::WindowsRefused => "Windows did not return the list of listening ports.",
            Self::KeptChanging => {
                "The list of listening ports kept changing while PortSleuth read it."
            }
            Self::Unreadable => {
                "Windows returned a list of listening ports that PortSleuth could not read."
            }
            Self::Stopped => {
                "The scan stopped before it finished because of an internal error in PortSleuth."
            }
        }
    }
}

/// What PortSleuth was doing when a worker stopped unexpectedly.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Task {
    Details,
    Terminate,
}

impl Task {
    fn message(self) -> &'static str {
        match self {
            Self::Details => {
                "PortSleuth hit an internal error while reading the process details. Nothing \
                 was changed."
            }
            // The worker may have stopped after TerminateProcess: claim nothing either way.
            Self::Terminate => {
                "PortSleuth hit an internal error while terminating the process, so it cannot \
                 tell whether the process ended."
            }
        }
    }
}

/// Errors sent to the frontend as `{ "kind", "message", "detail"? }`. `kind` is stable for the
/// UI to branch on; `message` says what happened and why, when known, in plain words (the UI
/// adds the next step by kind); `detail` holds the raw OS text or code, shown only on request.
#[derive(Debug, thiserror::Error)]
pub enum AppError {
    /// The current platform adapter does not support this yet.
    #[error("{feature} is not available on this platform yet.")]
    NotImplemented { feature: &'static str },
    /// The OS could not list listening sockets; earlier results stay on screen (SPEC §5.2).
    #[error("{}", problem.message())]
    ScanFailed {
        problem: ScanProblem,
        detail: String,
    },
    /// The scan ran past its time budget; the UI keeps its last good list.
    #[error(
        "The scan did not finish within {seconds} seconds, so PortSleuth stopped waiting for it."
    )]
    Timeout { seconds: u64 },
    /// A scan that timed out is still running, so a new one is not started on top of it.
    #[error("An earlier scan that ran too long is still finishing, so a new one was not started.")]
    ScanBusy,
    /// A PID that cannot name a process with details (0 is the System Idle placeholder).
    #[error("PID {pid} is a Windows placeholder, not a program, so it has no details to read.")]
    InvalidPid { pid: u32 },
    /// No process with this PID is running; it may have exited since the last scan.
    #[error("No process with PID {pid} is running. It probably exited after the last scan.")]
    ProcessNotFound { pid: u32 },
    /// A background worker stopped unexpectedly (a panic; release builds abort instead).
    #[error("{}", task.message())]
    Internal { task: Task, detail: String },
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

    /// The raw technical cause (OS function, error code, panic text), if there is one.
    pub fn detail(&self) -> Option<&str> {
        match self {
            Self::ScanFailed { detail, .. } | Self::Internal { detail, .. } => Some(detail),
            _ => None,
        }
    }
}

impl Serialize for AppError {
    fn serialize<S: Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        let detail = self.detail();
        let mut out = serializer.serialize_struct("AppError", 2 + usize::from(detail.is_some()))?;
        out.serialize_field("kind", self.kind())?;
        out.serialize_field("message", &self.to_string())?;
        if let Some(detail) = detail {
            out.serialize_field("detail", detail)?;
        }
        out.end()
    }
}

#[cfg(test)]
mod tests {
    use super::{AppError, ScanProblem, Task};

    fn json(err: &AppError) -> String {
        serde_json::to_string(err).unwrap()
    }

    #[test]
    fn not_implemented_serializes_without_a_detail() {
        let err = AppError::NotImplemented {
            feature: "Linux support",
        };
        assert_eq!(
            json(&err),
            r#"{"kind":"not_implemented","message":"Linux support is not available on this platform yet."}"#
        );
    }

    #[test]
    fn timeout_and_scan_busy_say_what_happened_without_claiming_results_were_kept() {
        // The UI knows whether earlier results are on screen; the backend does not.
        assert_eq!(
            json(&AppError::Timeout { seconds: 5 }),
            r#"{"kind":"timeout","message":"The scan did not finish within 5 seconds, so PortSleuth stopped waiting for it."}"#
        );
        assert_eq!(
            json(&AppError::ScanBusy),
            r#"{"kind":"scan_busy","message":"An earlier scan that ran too long is still finishing, so a new one was not started."}"#
        );
    }

    #[test]
    fn scan_failures_keep_the_os_code_out_of_the_message_and_in_the_detail() {
        let cases = [
            (
                ScanProblem::WindowsRefused,
                "Windows did not return the list of listening ports.",
            ),
            (
                ScanProblem::KeptChanging,
                "The list of listening ports kept changing while PortSleuth read it.",
            ),
            (
                ScanProblem::Unreadable,
                "Windows returned a list of listening ports that PortSleuth could not read.",
            ),
            (
                ScanProblem::Stopped,
                "The scan stopped before it finished because of an internal error in PortSleuth.",
            ),
        ];
        for (problem, message) in cases {
            let err = AppError::ScanFailed {
                problem,
                detail: "GetExtendedTcpTable (IPv4) failed with Windows error 87.".to_owned(),
            };
            assert_eq!(
                json(&err),
                format!(
                    r#"{{"kind":"scan_failed","message":"{message}","detail":"GetExtendedTcpTable (IPv4) failed with Windows error 87."}}"#
                ),
                "{problem:?}"
            );
            assert!(!err.to_string().contains("87"), "{problem:?}");
        }
    }

    #[test]
    fn details_errors_explain_the_pid() {
        assert_eq!(
            json(&AppError::InvalidPid { pid: 0 }),
            r#"{"kind":"invalid_pid","message":"PID 0 is a Windows placeholder, not a program, so it has no details to read."}"#
        );
        assert_eq!(
            json(&AppError::ProcessNotFound { pid: 18452 }),
            r#"{"kind":"process_not_found","message":"No process with PID 18452 is running. It probably exited after the last scan."}"#
        );
    }

    #[test]
    fn internal_errors_name_the_task_and_keep_the_cause_in_the_detail() {
        let details = AppError::Internal {
            task: Task::Details,
            detail: "task 7 panicked".to_owned(),
        };
        assert_eq!(
            json(&details),
            r#"{"kind":"internal","message":"PortSleuth hit an internal error while reading the process details. Nothing was changed.","detail":"task 7 panicked"}"#
        );
        // A terminate that crashed may or may not have ended the process: say so, claim nothing.
        let terminate = AppError::Internal {
            task: Task::Terminate,
            detail: "task 8 panicked".to_owned(),
        };
        assert_eq!(
            terminate.to_string(),
            "PortSleuth hit an internal error while terminating the process, so it cannot tell \
             whether the process ended."
        );
        assert_eq!(terminate.detail(), Some("task 8 panicked"));
    }
}
