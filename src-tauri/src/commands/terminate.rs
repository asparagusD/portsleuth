//! The terminate flow behind the `terminate_process` command (docs/SPEC.md §5.5): refuse
//! without any OS call what the request alone rules out, let the platform read the process
//! and run the guard on one held handle, then turn the outcome into a user-facing message.

use crate::errors::AppError;
use crate::models::{OperationResult, Outcome, ProcessIdentity};
use crate::platform::{ProcessTerminator, TerminateOutcome};
use crate::terminate_guard::{DenyReason, check_termination_allowed};

/// Seconds the platform waits for the process to exit; named in the "still exiting" message.
pub const EXIT_WAIT_SECONDS: u32 = 2;

/// Terminates `pid` only if it still is the process in `expected` and the guard allows it.
/// A PID that differs from the identity, PID 0/4 and PortSleuth itself are refused before any
/// OS call; everything else is decided by the guard on what the platform reads right now.
pub fn terminate_process(
    terminator: &impl ProcessTerminator,
    pid: u32,
    expected: &ProcessIdentity,
    self_pid: u32,
) -> Result<OperationResult, AppError> {
    let outcome = if pid != expected.pid {
        TerminateOutcome::Refused(DenyReason::IdentityChanged)
    } else if let Err(reason @ (DenyReason::SystemProcess | DenyReason::SelfProtection)) =
        check_termination_allowed(None, expected, self_pid)
    {
        TerminateOutcome::Refused(reason)
    } else {
        terminator.terminate(pid, &|current| {
            check_termination_allowed(current, expected, self_pid)
        })?
    };
    Ok(outcome_message(
        &outcome,
        pid,
        program_name(&expected.exe_path),
    ))
}

/// The message for each outcome. `name` is the program file name captured at scan time.
/// None of them claims the list was refreshed: the UI says that after it rescans.
pub fn outcome_message(outcome: &TerminateOutcome, pid: u32, name: &str) -> OperationResult {
    let (kind, message) = match outcome {
        TerminateOutcome::Terminated => (
            Outcome::Terminated,
            format!("Terminated {name} (PID {pid})."),
        ),
        TerminateOutcome::StillExiting => (
            Outcome::StillExiting,
            format!(
                "Windows accepted the request to terminate {name} (PID {pid}), but it was still \
                 running after {EXIT_WAIT_SECONDS} seconds. Refresh to check again."
            ),
        ),
        TerminateOutcome::AccessDenied => (
            Outcome::AccessDenied,
            format!(
                "Windows denied access to terminate {name} (PID {pid}). It belongs to another \
                 user or runs with higher privileges, and PortSleuth does not elevate itself. \
                 To end it, use a tool running as that user or as administrator."
            ),
        ),
        // The Windows text and code go in `detail`, never in the message (C7.1).
        TerminateOutcome::Failed(_) => (
            Outcome::Failed,
            format!(
                "Windows could not terminate {name} (PID {pid}). Nothing else was tried. \
                 Refresh to see whether it is still running."
            ),
        ),
        TerminateOutcome::Refused(DenyReason::AlreadyExited) => (
            Outcome::AlreadyExited,
            format!("{name} (PID {pid}) is no longer running, so there was nothing to terminate."),
        ),
        TerminateOutcome::Refused(DenyReason::IdentityChanged) => (
            Outcome::IdentityChanged,
            format!(
                "PID {pid} now belongs to a different process than the one you selected. \
                 Nothing was terminated."
            ),
        ),
        TerminateOutcome::Refused(DenyReason::SystemProcess | DenyReason::CriticalProcess) => (
            Outcome::Protected,
            format!(
                "{name} (PID {pid}) is a protected Windows process. PortSleuth never terminates it."
            ),
        ),
        TerminateOutcome::Refused(DenyReason::SelfProtection) => (
            Outcome::Protected,
            "PortSleuth cannot terminate itself or a process it started.".to_owned(),
        ),
        TerminateOutcome::Refused(DenyReason::MorePrivileged) => (
            Outcome::Protected,
            format!(
                "{name} (PID {pid}) runs with higher privileges than PortSleuth (for example \
                 as administrator). PortSleuth does not end it; if you trust this process, end \
                 it from an elevated tool."
            ),
        ),
        TerminateOutcome::Refused(DenyReason::PrivilegeUnknown) => (
            Outcome::Protected,
            format!(
                "PortSleuth could not confirm that {name} (PID {pid}) runs without higher \
                 privileges than PortSleuth, so it was not terminated. If you trust this \
                 process, end it from an elevated tool."
            ),
        ),
    };
    let detail = match outcome {
        TerminateOutcome::Failed(detail) => Some(detail.clone()),
        _ => None,
    };
    OperationResult {
        // Only a confirmed exit is a success.
        success: kind == Outcome::Terminated,
        outcome: kind,
        message,
        detail,
    }
}

/// The file name at the end of a Windows path.
pub fn program_name(exe_path: &str) -> &str {
    exe_path.rsplit('\\').next().unwrap_or(exe_path)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::terminate_guard::ProcessSnapshot;
    use std::cell::Cell;

    const ME: u32 = 7720;
    const NODE: &str = r"C:\Program Files\nodejs\node.exe";
    const STARTED: &str = "2026-11-29T08:14:03Z";

    fn node(pid: u32) -> ProcessIdentity {
        ProcessIdentity {
            pid,
            start_time: STARTED.to_owned(),
            exe_path: NODE.to_owned(),
        }
    }

    /// Reports `current` to the guard and, if it allows, "terminates" with `then`.
    struct Fake {
        current: Option<ProcessSnapshot>,
        then: TerminateOutcome,
        asked: Cell<bool>,
        terminated: Cell<bool>,
    }

    impl Fake {
        fn new(current: Option<ProcessSnapshot>, then: TerminateOutcome) -> Self {
            Self {
                current,
                then,
                asked: Cell::new(false),
                terminated: Cell::new(false),
            }
        }
        fn running(pid: u32, then: TerminateOutcome) -> Self {
            Self::new(
                Some(ProcessSnapshot {
                    pid,
                    start_time: Some(STARTED.to_owned()),
                    exe_path: Some(NODE.to_owned()),
                    ancestors: vec![9120],
                    more_privileged: Some(false),
                }),
                then,
            )
        }
    }

    impl ProcessTerminator for Fake {
        fn terminate(
            &self,
            _pid: u32,
            check: &dyn Fn(Option<ProcessSnapshot>) -> Result<(), DenyReason>,
        ) -> Result<TerminateOutcome, AppError> {
            self.asked.set(true);
            if let Err(reason) = check(self.current.clone()) {
                return Ok(TerminateOutcome::Refused(reason));
            }
            self.terminated.set(true);
            Ok(self.then.clone())
        }
    }

    fn run(fake: &Fake, pid: u32, expected: &ProcessIdentity) -> OperationResult {
        terminate_process(fake, pid, expected, ME).expect("no AppError")
    }

    #[test]
    fn every_outcome_and_refusal_has_its_message() {
        use TerminateOutcome::*;
        let cases = [
            (Terminated, true, "Terminated node.exe (PID 18452)."),
            (
                StillExiting,
                false,
                "Windows accepted the request to terminate node.exe (PID 18452), but it was still \
                 running after 2 seconds. Refresh to check again.",
            ),
            (
                AccessDenied,
                false,
                "Windows denied access to terminate node.exe (PID 18452). It belongs to another \
                 user or runs with higher privileges, and PortSleuth does not elevate itself. \
                 To end it, use a tool running as that user or as administrator.",
            ),
            (
                Failed("TerminateProcess failed: The handle is invalid. (0x80070006)".to_owned()),
                false,
                "Windows could not terminate node.exe (PID 18452). Nothing else was tried. \
                 Refresh to see whether it is still running.",
            ),
            (
                Refused(DenyReason::AlreadyExited),
                false,
                "node.exe (PID 18452) is no longer running, so there was nothing to terminate.",
            ),
            (
                Refused(DenyReason::IdentityChanged),
                false,
                "PID 18452 now belongs to a different process than the one you selected. \
                 Nothing was terminated.",
            ),
            (
                Refused(DenyReason::SystemProcess),
                false,
                "node.exe (PID 18452) is a protected Windows process. PortSleuth never \
                 terminates it.",
            ),
            (
                Refused(DenyReason::CriticalProcess),
                false,
                "node.exe (PID 18452) is a protected Windows process. PortSleuth never \
                 terminates it.",
            ),
            (
                Refused(DenyReason::SelfProtection),
                false,
                "PortSleuth cannot terminate itself or a process it started.",
            ),
            (
                Refused(DenyReason::MorePrivileged),
                false,
                "node.exe (PID 18452) runs with higher privileges than PortSleuth (for example \
                 as administrator). PortSleuth does not end it; if you trust this process, end \
                 it from an elevated tool.",
            ),
            (
                Refused(DenyReason::PrivilegeUnknown),
                false,
                "PortSleuth could not confirm that node.exe (PID 18452) runs without higher \
                 privileges than PortSleuth, so it was not terminated. If you trust this \
                 process, end it from an elevated tool.",
            ),
        ];
        for (outcome, success, message) in cases {
            let result = outcome_message(&outcome, 18452, "node.exe");
            assert_eq!(result.success, success, "{outcome:?}");
            assert_eq!(result.message, message, "{outcome:?}");
        }
    }

    #[test]
    fn only_a_failure_carries_the_windows_detail_and_never_in_the_message() {
        let failed = outcome_message(
            &TerminateOutcome::Failed(
                "TerminateProcess failed: The handle is invalid. (0x80070006)".to_owned(),
            ),
            18452,
            "node.exe",
        );
        assert_eq!(
            failed.detail.as_deref(),
            Some("TerminateProcess failed: The handle is invalid. (0x80070006)")
        );
        assert!(!failed.message.contains("0x8007"));
        let denied = outcome_message(&TerminateOutcome::AccessDenied, 18452, "node.exe");
        assert_eq!(denied.detail, None);
    }

    #[test]
    fn every_outcome_and_refusal_has_its_kind_for_the_ui() {
        use TerminateOutcome::*;
        let cases = [
            (Terminated, Outcome::Terminated),
            (StillExiting, Outcome::StillExiting),
            (AccessDenied, Outcome::AccessDenied),
            (Failed("x".to_owned()), Outcome::Failed),
            (Refused(DenyReason::AlreadyExited), Outcome::AlreadyExited),
            (
                Refused(DenyReason::IdentityChanged),
                Outcome::IdentityChanged,
            ),
            (Refused(DenyReason::SystemProcess), Outcome::Protected),
            (Refused(DenyReason::CriticalProcess), Outcome::Protected),
            (Refused(DenyReason::SelfProtection), Outcome::Protected),
            (Refused(DenyReason::MorePrivileged), Outcome::Protected),
            (Refused(DenyReason::PrivilegeUnknown), Outcome::Protected),
        ];
        for (outcome, kind) in cases {
            let result = outcome_message(&outcome, 18452, "node.exe");
            assert_eq!(result.outcome, kind, "{outcome:?}");
            // Only a confirmed exit counts as success.
            assert_eq!(result.success, kind == Outcome::Terminated, "{outcome:?}");
        }
    }

    #[test]
    fn a_matching_process_is_terminated_and_named_from_the_scan() {
        let fake = Fake::running(18452, TerminateOutcome::Terminated);
        let result = run(&fake, 18452, &node(18452));
        assert!(fake.terminated.get());
        assert_eq!(result.message, "Terminated node.exe (PID 18452).");
        assert!(result.success);
    }

    #[test]
    fn the_guard_runs_on_what_the_platform_reads() {
        let mut fake = Fake::running(18452, TerminateOutcome::Terminated);
        if let Some(current) = fake.current.as_mut() {
            current.start_time = Some("2026-11-29T09:40:51Z".to_owned());
        }
        let result = run(&fake, 18452, &node(18452));
        assert!(fake.asked.get() && !fake.terminated.get());
        assert!(
            result
                .message
                .starts_with("PID 18452 now belongs to a different process")
        );
    }

    #[test]
    fn a_pid_that_does_not_match_the_identity_never_reaches_the_os() {
        let fake = Fake::running(18456, TerminateOutcome::Terminated);
        let result = run(&fake, 18456, &node(18452));
        assert!(!fake.asked.get());
        assert!(!result.success);
        assert!(
            result
                .message
                .starts_with("PID 18456 now belongs to a different process")
        );
    }

    #[test]
    fn pid_0_pid_4_and_portsleuth_never_reach_the_os() {
        for pid in [0, 4, ME] {
            let fake = Fake::running(pid, TerminateOutcome::Terminated);
            let result = run(&fake, pid, &node(pid));
            assert!(!fake.asked.get(), "PID {pid} reached the platform");
            assert!(!result.success, "PID {pid}");
        }
        let me = run(
            &Fake::running(ME, TerminateOutcome::Terminated),
            ME,
            &node(ME),
        );
        assert_eq!(
            me.message,
            "PortSleuth cannot terminate itself or a process it started."
        );
        let system = run(&Fake::running(4, TerminateOutcome::Terminated), 4, &node(4));
        assert!(system.message.contains("protected Windows process"));
    }

    #[test]
    fn a_process_gone_before_the_read_is_reported_as_exited() {
        let fake = Fake::new(None, TerminateOutcome::Terminated);
        let result = run(&fake, 18452, &node(18452));
        assert!(!fake.terminated.get());
        assert_eq!(
            result.message,
            "node.exe (PID 18452) is no longer running, so there was nothing to terminate."
        );
    }

    #[test]
    fn access_denied_after_the_guard_allows_is_explained_without_elevation() {
        let fake = Fake::running(18452, TerminateOutcome::AccessDenied);
        let result = run(&fake, 18452, &node(18452));
        assert!(!result.success);
        assert!(
            result
                .message
                .contains("PortSleuth does not elevate itself")
        );
    }

    #[test]
    fn a_process_portsleuth_started_is_refused_without_terminating() {
        let mut fake = Fake::running(18452, TerminateOutcome::Terminated);
        if let Some(current) = fake.current.as_mut() {
            current.ancestors = vec![ME];
        }
        let result = run(&fake, 18452, &node(18452));
        assert!(fake.asked.get() && !fake.terminated.get());
        assert_eq!(result.outcome, Outcome::Protected);
        assert_eq!(
            result.message,
            "PortSleuth cannot terminate itself or a process it started."
        );
    }

    #[test]
    fn a_more_privileged_process_is_refused_without_terminating() {
        let mut fake = Fake::running(18452, TerminateOutcome::Terminated);
        if let Some(current) = fake.current.as_mut() {
            current.more_privileged = Some(true);
        }
        let result = run(&fake, 18452, &node(18452));
        assert!(fake.asked.get() && !fake.terminated.get());
        assert_eq!(result.outcome, Outcome::Protected);
        assert!(
            result
                .message
                .contains("runs with higher privileges than PortSleuth")
        );
    }

    #[test]
    fn the_program_name_is_the_file_name_of_the_scan_path() {
        assert_eq!(program_name(NODE), "node.exe");
        assert_eq!(
            program_name(r"\\?\D:\tools\api server.exe"),
            "api server.exe"
        );
        assert_eq!(program_name("node.exe"), "node.exe");
    }
}
