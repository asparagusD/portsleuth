//! Process details for the details panel (docs/SPEC.md §5.4): one PID read fresh, plus one
//! plain-language line for every field that could not be read. Nothing is filled in with a
//! guess, and no command line, environment or process memory is read (CLAUDE.md constraint 5).

use std::time::{Duration, UNIX_EPOCH};

use crate::errors::AppError;
use crate::models::{ProcessDetails, ProcessIdentity};
use crate::platform::{PlatformAdapter, ProcessFacts};
use crate::scan::{classify, rfc3339_utc};
use crate::terminate_guard::termination_tier;

/// The Windows kernel ("System"). It has no executable file.
pub const KERNEL_PID: u32 = 4;

const DENIED: &str = "Windows denied access because the process runs under another account or \
                      with higher privileges than PortSleuth. PortSleuth does not request \
                      administrator rights.";
const NOT_REPORTED: &str = "Windows did not report it for this process.";
const KERNEL_NO_FILE: &str = "PID 4 is the Windows kernel, which has no executable file.";

/// Reads one process. PID 0 is refused; a PID that is not running is `ProcessNotFound`.
/// `self_pid` is PortSleuth's own PID, for the termination tier.
pub fn process_details(
    adapter: &impl PlatformAdapter,
    pid: u32,
    self_pid: u32,
) -> Result<ProcessDetails, AppError> {
    if pid == 0 {
        return Err(AppError::InvalidPid { pid });
    }
    let facts = adapter
        .process_metadata(&[pid])
        .remove(&pid)
        .map(ProcessFacts::normalized)
        .ok_or(AppError::ProcessNotFound { pid })?;
    let start_time = facts
        .start_time
        .map(|secs| rfc3339_utc(UNIX_EPOCH + Duration::from_secs(secs)));
    let termination = termination_tier(
        pid,
        adapter.termination_snapshot(pid).as_ref(),
        facts.user.as_deref(),
        self_pid,
    );
    Ok(ProcessDetails {
        termination,
        pid,
        metadata_status: classify(Some(&facts)),
        process_identity: ProcessIdentity::from_parts(
            Some(pid),
            start_time.as_deref(),
            facts.exe_path.as_deref(),
        ),
        limitations: limitations(pid, &facts),
        process_name: facts.name,
        executable_path: facts.exe_path,
        user: facts.user,
        parent_pid: facts.parent_pid,
        start_time,
    })
}

/// One line per missing field, in panel order. The path, the user and the start time are read
/// through a process handle, so only they can blame a denied handle; the name and parent PID
/// come from the process list.
pub fn limitations(pid: u32, f: &ProcessFacts) -> Vec<String> {
    let fields = [
        ("Process name", f.name.is_none(), false),
        ("Executable path", f.exe_path.is_none(), true),
        ("User", f.user.is_none(), true),
        ("Parent PID", f.parent_pid.is_none(), false),
        ("Start time", f.start_time.is_none(), true),
    ];
    fields
        .into_iter()
        .filter(|&(_, missing, _)| missing)
        .map(|(field, _, needs_handle)| {
            let reason = if pid == KERNEL_PID && field == "Executable path" {
                KERNEL_NO_FILE
            } else if needs_handle && f.access_denied {
                DENIED
            } else {
                NOT_REPORTED
            };
            format!("{field} unavailable: {reason}")
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::{MetadataStatus, Platform, TerminationTier};
    use crate::platform::RawListener;
    use crate::terminate_guard::ProcessSnapshot;
    use std::collections::HashMap;

    const ME: u32 = 7720;

    struct Fake(HashMap<u32, ProcessFacts>);

    impl PlatformAdapter for Fake {
        fn platform(&self) -> Platform {
            Platform::Windows
        }
        fn list_listeners(&self) -> Result<Vec<RawListener>, AppError> {
            Ok(vec![])
        }
        fn process_metadata(&self, pids: &[u32]) -> HashMap<u32, ProcessFacts> {
            pids.iter()
                .filter_map(|p| Some((*p, self.0.get(p)?.clone())))
                .collect()
        }
    }

    fn full() -> ProcessFacts {
        ProcessFacts {
            name: Some("node.exe".to_owned()),
            exe_path: Some(r"C:\Program Files\nodejs\node.exe".to_owned()),
            user: Some("dev".to_owned()),
            parent_pid: Some(9120),
            start_time: Some(1_764_321_243),
            access_denied: false,
        }
    }

    fn denied() -> ProcessFacts {
        ProcessFacts {
            exe_path: None,
            user: None,
            access_denied: true,
            ..full()
        }
    }

    #[test]
    fn a_fully_read_process_has_no_limitations() {
        assert!(limitations(18452, &full()).is_empty());
    }

    #[test]
    fn a_denied_handle_explains_only_the_fields_that_need_it() {
        // As measured on svchost in C5.2: path, user and start time all need the denied
        // handle; the parent PID comes from the process list.
        let f = ProcessFacts {
            parent_pid: None,
            start_time: None,
            ..denied()
        };
        let denied = format!(" unavailable: {DENIED}");
        assert_eq!(
            limitations(1772, &f),
            [
                format!("Executable path{denied}"),
                format!("User{denied}"),
                format!("Parent PID unavailable: {NOT_REPORTED}"),
                format!("Start time{denied}"),
            ]
        );
    }

    #[test]
    fn a_missing_field_without_a_denial_is_not_blamed_on_permissions() {
        let f = ProcessFacts {
            user: None,
            ..full()
        };
        assert_eq!(
            limitations(18452, &f),
            ["User unavailable: Windows did not report it for this process."]
        );
    }

    #[test]
    fn the_kernel_path_is_explained_as_having_no_file() {
        assert_eq!(
            limitations(KERNEL_PID, &denied())[0],
            "Executable path unavailable: PID 4 is the Windows kernel, which has no executable file."
        );
    }

    #[test]
    fn empty_values_count_as_missing_and_every_field_gets_a_line() {
        let f = ProcessFacts {
            name: Some(String::new()),
            start_time: Some(0),
            ..ProcessFacts::default()
        };
        let adapter = Fake(HashMap::from([(77, f)]));
        let details = process_details(&adapter, 77, ME).expect("details");
        assert_eq!(details.process_name, None);
        assert_eq!(details.limitations.len(), 5);
        assert!(details.limitations[0].starts_with("Process name unavailable: "));
        assert!(details.limitations[4].starts_with("Start time unavailable: "));
    }

    #[test]
    fn details_fill_every_field_status_and_identity() {
        let adapter = Fake(HashMap::from([(18452, full())]));
        let d = process_details(&adapter, 18452, ME).expect("details");
        assert_eq!(d.process_name.as_deref(), Some("node.exe"));
        assert_eq!(d.parent_pid, Some(9120));
        assert_eq!(d.start_time.as_deref(), Some("2025-11-28T09:14:03Z"));
        assert_eq!(d.metadata_status, MetadataStatus::Available);
        let id = d.process_identity.expect("identity");
        assert_eq!(
            (id.pid, id.start_time.as_str()),
            (18452, "2025-11-28T09:14:03Z")
        );
        assert!(d.limitations.is_empty());
        let d = process_details(&Fake(HashMap::from([(1772, denied())])), 1772, ME).unwrap();
        assert_eq!(d.metadata_status, MetadataStatus::PermissionDenied);
        assert_eq!(d.process_identity, None);
    }

    /// Facts plus what the guard would read, so the tier wiring can be tested.
    struct WithSnapshot(Fake, ProcessSnapshot);

    impl PlatformAdapter for WithSnapshot {
        fn platform(&self) -> Platform {
            Platform::Windows
        }
        fn list_listeners(&self) -> Result<Vec<RawListener>, AppError> {
            Ok(vec![])
        }
        fn process_metadata(&self, pids: &[u32]) -> HashMap<u32, ProcessFacts> {
            self.0.process_metadata(pids)
        }
        fn termination_snapshot(&self, pid: u32) -> Option<ProcessSnapshot> {
            (pid == self.1.pid).then(|| self.1.clone())
        }
    }

    #[test]
    fn the_tier_comes_from_the_guard_rules_and_the_user_read_for_the_panel() {
        let read = |user: &str| {
            let facts = ProcessFacts {
                user: Some(user.to_owned()),
                ..full()
            };
            let snapshot = ProcessSnapshot {
                pid: 18452,
                start_time: Some("2025-11-28T09:14:03Z".to_owned()),
                exe_path: Some(r"C:\Program Files\nodejs\node.exe".to_owned()),
                ancestors: vec![9120],
                more_privileged: Some(false),
            };
            let adapter = WithSnapshot(Fake(HashMap::from([(18452, facts)])), snapshot);
            process_details(&adapter, 18452, ME).unwrap().termination
        };
        assert_eq!(read("dev"), TerminationTier::Allowed);
        assert_eq!(
            read(r"NT AUTHORITY\NETWORK SERVICE"),
            TerminationTier::Caution
        );
        // Without a snapshot (the default adapter), nothing can be confirmed.
        let plain = Fake(HashMap::from([(18452, full())]));
        assert_eq!(
            process_details(&plain, 18452, ME).unwrap().termination,
            TerminationTier::Unverifiable
        );
    }

    #[test]
    fn pid_zero_is_refused_and_a_gone_process_is_not_found() {
        let adapter = Fake(HashMap::from([(0, full())]));
        assert!(matches!(
            process_details(&adapter, 0, ME),
            Err(AppError::InvalidPid { pid: 0 })
        ));
        assert!(matches!(
            process_details(&adapter, 18452, ME),
            Err(AppError::ProcessNotFound { pid: 18452 })
        ));
    }
}
