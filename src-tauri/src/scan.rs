//! Turns what the platform adapter reports into the `ScanResult` sent to the frontend.

use std::collections::{BTreeSet, HashMap};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{self, RecvTimeoutError};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use crate::errors::{AppError, ScanProblem};
use crate::models::{ListeningSocket, MetadataStatus, ProcessIdentity, ScanResult};
use crate::platform::{PlatformAdapter, ProcessFacts, RawListener};

/// The whole scan (socket tables and metadata) must finish within this.
pub const SCAN_BUDGET: Duration = Duration::from_secs(5);

/// Set while a scan worker runs, including one that already timed out.
static SCAN_RUNNING: AtomicBool = AtomicBool::new(false);

/// One scan now. Blocking: callers run it off the UI thread.
pub fn scan(adapter: &impl PlatformAdapter) -> Result<ScanResult, AppError> {
    let started = Instant::now();
    let result = scan_at(adapter, SystemTime::now());
    match &result {
        Ok(r) => log::debug!(
            "scan: {} sockets in {} ms",
            r.sockets.len(),
            started.elapsed().as_millis()
        ),
        Err(e) => log::debug!(
            "scan failed after {} ms: {}",
            started.elapsed().as_millis(),
            e.kind()
        ),
    }
    result
}

/// One scan on a worker thread, given at most `SCAN_BUDGET`. Never hangs the caller; never
/// starts a second worker while an earlier one (even a timed-out one) is still running.
pub fn scan_with_budget<A>(adapter: A) -> Result<ScanResult, AppError>
where
    A: PlatformAdapter + Send + 'static,
{
    run_with_budget(SCAN_BUDGET, &SCAN_RUNNING, move || scan(&adapter))
}

/// Clears the "running" flag when the worker ends, even if it panics.
struct RunningGuard(&'static AtomicBool);

impl Drop for RunningGuard {
    fn drop(&mut self) {
        self.0.store(false, Ordering::SeqCst);
    }
}

/// Runs `work` on its own thread and waits at most `budget` for it. A worker that misses the
/// budget keeps running in the background (Windows calls cannot be cancelled) and keeps
/// `running` set until it ends, so callers get `ScanBusy` instead of a pile of stuck threads.
fn run_with_budget<T, F>(
    budget: Duration,
    running: &'static AtomicBool,
    work: F,
) -> Result<T, AppError>
where
    T: Send + 'static,
    F: FnOnce() -> Result<T, AppError> + Send + 'static,
{
    if running.swap(true, Ordering::SeqCst) {
        return Err(AppError::ScanBusy);
    }
    let (tx, rx) = mpsc::channel();
    let spawned = std::thread::Builder::new()
        .name("portsleuth-scan".to_owned())
        .spawn(move || {
            let guard = RunningGuard(running);
            let result = work();
            // Free the slot before reporting, so an immediate next scan is not refused.
            drop(guard);
            tx.send(result).ok();
        });
    if let Err(err) = spawned {
        running.store(false, Ordering::SeqCst);
        return Err(AppError::ScanFailed {
            problem: ScanProblem::Stopped,
            detail: format!("Could not start the scan worker: {err}"),
        });
    }
    match rx.recv_timeout(budget) {
        Ok(result) => result,
        Err(RecvTimeoutError::Timeout) => {
            log::debug!("scan exceeded its {} s budget", budget.as_secs());
            Err(AppError::Timeout {
                seconds: budget.as_secs(),
            })
        }
        Err(RecvTimeoutError::Disconnected) => Err(AppError::ScanFailed {
            problem: ScanProblem::Stopped,
            detail: "The scan worker stopped without an answer.".to_owned(),
        }),
    }
}

/// One scan stamped with `now`. Every listener becomes a socket; a socket is never dropped
/// because its process could not be read.
pub fn scan_at(adapter: &impl PlatformAdapter, now: SystemTime) -> Result<ScanResult, AppError> {
    let started = Instant::now();
    let listeners = adapter.list_listeners()?;
    let pids: Vec<u32> = listeners
        .iter()
        .map(|l| l.pid)
        .collect::<BTreeSet<_>>()
        .into_iter()
        .collect();
    let facts: HashMap<u32, ProcessFacts> = adapter
        .process_metadata(&pids)
        .into_iter()
        .map(|(pid, f)| (pid, f.normalized()))
        .collect();

    let sockets: Vec<ListeningSocket> = listeners
        .into_iter()
        .map(|l| {
            let f = facts.get(&l.pid);
            socket_with_metadata(l, f)
        })
        .collect();
    let limited: BTreeSet<u32> = sockets
        .iter()
        .filter(|s| {
            matches!(
                s.metadata_status,
                MetadataStatus::Partial | MetadataStatus::PermissionDenied
            )
        })
        .filter_map(|s| s.pid)
        .collect();
    let warnings = limited_warning(limited.len()).into_iter().collect();

    Ok(ScanResult {
        sockets,
        scanned_at: rfc3339_utc(now),
        platform: adapter.platform(),
        warnings,
        duration_ms: u64::try_from(started.elapsed().as_millis()).unwrap_or(u64::MAX),
    })
}

/// available: name, path and owner read. permission_denied: Windows refused access and
/// neither path nor owner could be read. unknown: no such process (exited or never found).
/// Anything in between is partial.
pub fn classify(facts: Option<&ProcessFacts>) -> MetadataStatus {
    let Some(f) = facts else {
        return MetadataStatus::Unknown;
    };
    if f.name.is_some() && f.exe_path.is_some() && f.user.is_some() {
        MetadataStatus::Available
    } else if f.access_denied && f.exe_path.is_none() && f.user.is_none() {
        MetadataStatus::PermissionDenied
    } else {
        MetadataStatus::Partial
    }
}

fn socket_with_metadata(l: RawListener, facts: Option<&ProcessFacts>) -> ListeningSocket {
    let mut socket = ListeningSocket {
        pid: Some(l.pid),
        ..ListeningSocket::bare(&l.local_address, l.port, classify(facts))
    };
    if let Some(f) = facts {
        let start_time = f
            .start_time
            .map(|secs| rfc3339_utc(UNIX_EPOCH + Duration::from_secs(secs)));
        socket.process_identity =
            ProcessIdentity::from_parts(Some(l.pid), start_time.as_deref(), f.exe_path.as_deref());
        socket.process_name = f.name.clone();
        socket.executable_path = f.exe_path.clone();
        socket.user = f.user.clone();
        socket.parent_pid = f.parent_pid;
        socket.start_time = start_time;
    }
    socket
}

/// One plain-language line when some processes could not be fully read.
fn limited_warning(count: usize) -> Option<String> {
    let noun = match count {
        0 => return None,
        1 => "process",
        _ => "processes",
    };
    Some(format!(
        "Some process details were unavailable for {count} {noun}, usually because Windows \
         restricts access to system and elevated processes. PortSleuth runs without \
         administrator rights and does not ask for them."
    ))
}

/// `YYYY-MM-DDTHH:MM:SSZ` in UTC, truncated to the second. A clock before 1970 reads as 1970.
pub fn rfc3339_utc(time: SystemTime) -> String {
    let secs = time
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    let (days, rem) = (secs / 86_400, secs % 86_400);
    let (year, month, day) = civil_from_days(days);
    format!(
        "{year:04}-{month:02}-{day:02}T{:02}:{:02}:{:02}Z",
        rem / 3600,
        rem % 3600 / 60,
        rem % 60
    )
}

/// Days since 1970-01-01 to a proleptic Gregorian date (Howard Hinnant's algorithm).
fn civil_from_days(days: u64) -> (u64, u64, u64) {
    let z = days + 719_468;
    let era = z / 146_097;
    let doe = z % 146_097;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let day = doy - (153 * mp + 2) / 5 + 1;
    let month = if mp < 10 { mp + 3 } else { mp - 9 };
    let year = yoe + era * 400 + u64::from(month <= 2);
    (year, month, day)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::{MetadataStatus, Platform, ProcessIdentity};
    use crate::platform::{PlatformAdapter, ProcessFacts, RawListener};
    use std::cell::RefCell;
    use std::collections::HashMap;
    use std::time::{Duration, UNIX_EPOCH};

    #[derive(Default)]
    struct Fake {
        listeners: Vec<RawListener>,
        facts: HashMap<u32, ProcessFacts>,
        fail: bool,
        asked_for: RefCell<Vec<u32>>,
    }

    impl PlatformAdapter for Fake {
        fn platform(&self) -> Platform {
            Platform::Windows
        }
        fn list_listeners(&self) -> Result<Vec<RawListener>, AppError> {
            if self.fail {
                return Err(AppError::ScanFailed {
                    problem: ScanProblem::WindowsRefused,
                    detail: "fake failure".to_owned(),
                });
            }
            Ok(self.listeners.clone())
        }
        fn process_metadata(&self, pids: &[u32]) -> HashMap<u32, ProcessFacts> {
            self.asked_for.borrow_mut().extend_from_slice(pids);
            self.facts
                .iter()
                .filter(|(pid, _)| pids.contains(pid))
                .map(|(pid, f)| (*pid, f.clone()))
                .collect()
        }
    }

    fn raw(addr: &str, port: u16, pid: u32) -> RawListener {
        RawListener {
            local_address: addr.to_owned(),
            port,
            pid,
        }
    }

    fn at(secs: u64) -> SystemTime {
        UNIX_EPOCH + Duration::from_secs(secs)
    }

    const NODE_EXE: &str = r"C:\Program Files\nodejs\node.exe";

    fn full() -> ProcessFacts {
        ProcessFacts {
            name: Some("node.exe".to_owned()),
            exe_path: Some(NODE_EXE.to_owned()),
            user: Some("dev".to_owned()),
            parent_pid: Some(9120),
            start_time: Some(1_795_850_043),
            access_denied: false,
        }
    }

    fn denied() -> ProcessFacts {
        ProcessFacts {
            name: Some("svchost.exe".to_owned()),
            parent_pid: Some(1044),
            start_time: Some(1_795_800_000),
            access_denied: true,
            ..ProcessFacts::default()
        }
    }

    #[test]
    fn classification_covers_all_four_statuses() {
        assert_eq!(classify(None), MetadataStatus::Unknown);
        assert_eq!(classify(Some(&full())), MetadataStatus::Available);
        assert_eq!(classify(Some(&denied())), MetadataStatus::PermissionDenied);
        // Name and path readable, owner not: partial.
        let no_user = ProcessFacts {
            user: None,
            ..full()
        };
        assert_eq!(classify(Some(&no_user)), MetadataStatus::Partial);
        // A kernel process with no executable file is partial, not "denied", unless Windows
        // actually refused access.
        let system = ProcessFacts {
            name: Some("System".to_owned()),
            ..ProcessFacts::default()
        };
        assert_eq!(classify(Some(&system)), MetadataStatus::Partial);
        // Access denied but something beyond the name was still read: partial.
        let denied_with_path = ProcessFacts {
            exe_path: Some(NODE_EXE.to_owned()),
            ..denied()
        };
        assert_eq!(classify(Some(&denied_with_path)), MetadataStatus::Partial);
        // A service whose owner is known (e.g. NETWORK SERVICE) but whose path is blocked.
        let denied_with_owner = ProcessFacts {
            user: Some("NETWORK SERVICE".to_owned()),
            ..denied()
        };
        assert_eq!(classify(Some(&denied_with_owner)), MetadataStatus::Partial);
    }

    #[test]
    fn empty_strings_and_a_zero_start_time_count_as_unreadable() {
        let raw = ProcessFacts {
            name: Some(String::new()),
            exe_path: Some(String::new()),
            user: Some(String::new()),
            parent_pid: Some(9120),
            start_time: Some(0),
            access_denied: false,
        };
        assert_eq!(
            raw.normalized(),
            ProcessFacts {
                parent_pid: Some(9120),
                ..ProcessFacts::default()
            }
        );
        assert_eq!(full().normalized(), full());
    }

    #[test]
    fn metadata_fills_every_field_and_the_identity() {
        let fake = Fake {
            listeners: vec![raw("0.0.0.0", 3000, 18452), raw("::", 3000, 18452)],
            facts: HashMap::from([(18452, full())]),
            ..Fake::default()
        };
        let result = scan_at(&fake, at(1_795_867_200)).unwrap();
        assert_eq!(result.platform, Platform::Windows);
        assert_eq!(result.scanned_at, "2026-11-28T12:00:00Z");
        // Measured by scan_at itself; a fake adapter answers well inside a second.
        assert!(
            result.duration_ms < 1_000,
            "duration_ms = {}",
            result.duration_ms
        );
        assert_eq!(result.sockets.len(), 2);
        for s in &result.sockets {
            assert_eq!(s.pid, Some(18452));
            assert_eq!(s.process_name.as_deref(), Some("node.exe"));
            assert_eq!(s.executable_path.as_deref(), Some(NODE_EXE));
            assert_eq!(s.user.as_deref(), Some("dev"));
            assert_eq!(s.parent_pid, Some(9120));
            assert_eq!(s.start_time.as_deref(), Some("2026-11-28T07:14:03Z"));
            assert_eq!(s.metadata_status, MetadataStatus::Available);
            assert_eq!(
                s.process_identity,
                Some(ProcessIdentity {
                    pid: 18452,
                    start_time: "2026-11-28T07:14:03Z".to_owned(),
                    exe_path: NODE_EXE.to_owned(),
                })
            );
        }
        assert!(result.warnings.is_empty(), "{:?}", result.warnings);
        // Dual-stack: the PID is looked up once, not once per socket.
        assert_eq!(*fake.asked_for.borrow(), [18452]);
    }

    #[test]
    fn no_socket_is_dropped_when_metadata_fails() {
        let fake = Fake {
            listeners: vec![
                raw("0.0.0.0", 3000, 18452),
                raw("0.0.0.0", 135, 1044),
                raw("0.0.0.0", 445, 4),
                raw("127.0.0.1", 9229, 777),
            ],
            facts: HashMap::from([
                (18452, full()),
                (1044, denied()),
                (
                    4,
                    ProcessFacts {
                        name: Some("System".to_owned()),
                        start_time: Some(0),
                        ..ProcessFacts::default()
                    },
                ),
                // PID 777 is missing: the process exited before it could be read.
            ]),
            ..Fake::default()
        };
        let result = scan_at(&fake, at(1_795_867_200)).unwrap();
        let rows: Vec<_> = result
            .sockets
            .iter()
            .map(|s| (s.port, s.pid, s.metadata_status))
            .collect();
        assert_eq!(
            rows,
            [
                (3000, Some(18452), MetadataStatus::Available),
                (135, Some(1044), MetadataStatus::PermissionDenied),
                (445, Some(4), MetadataStatus::Partial),
                (9229, Some(777), MetadataStatus::Unknown),
            ]
        );
        let svchost = &result.sockets[1];
        assert_eq!(svchost.process_name.as_deref(), Some("svchost.exe"));
        assert_eq!((&svchost.executable_path, &svchost.user), (&None, &None));
        assert_eq!(svchost.process_identity, None);
        // A start time of 0 is not 1970: it is unreadable.
        assert_eq!(result.sockets[2].start_time, None);
        let gone = &result.sockets[3];
        assert_eq!((&gone.process_name, gone.parent_pid), (&None, None));
        // One plain-language warning for the two limited processes (1044 and 4).
        assert_eq!(result.warnings.len(), 1);
        assert!(
            result.warnings[0].starts_with("Some process details were unavailable for 2 processes"),
            "{}",
            result.warnings[0]
        );
    }

    #[test]
    fn the_limited_warning_uses_the_singular_for_one_process() {
        let fake = Fake {
            listeners: vec![raw("0.0.0.0", 135, 1044)],
            facts: HashMap::from([(1044, denied())]),
            ..Fake::default()
        };
        let warnings = scan_at(&fake, at(0)).unwrap().warnings;
        assert!(warnings[0].starts_with("Some process details were unavailable for 1 process,"));
    }

    #[test]
    fn a_process_that_exits_between_listing_and_lookup_keeps_its_row_as_unknown() {
        // The socket table still lists PID 21036, but the metadata lookup no longer finds it.
        let fake = Fake {
            listeners: vec![raw("127.0.0.1", 5173, 21036)],
            facts: HashMap::new(),
            ..Fake::default()
        };
        let result = scan_at(&fake, at(0)).expect("no error for a vanished process");
        assert_eq!(result.sockets.len(), 1);
        let row = &result.sockets[0];
        assert_eq!((row.port, row.pid), (5173, Some(21036)));
        assert_eq!(row.metadata_status, MetadataStatus::Unknown);
        assert_eq!(row.process_identity, None);
        assert!(result.warnings.is_empty(), "{:?}", result.warnings);
    }

    use std::sync::atomic::{AtomicBool, Ordering};
    use std::sync::mpsc;
    use std::thread;
    use std::time::Instant;

    const LONG: Duration = Duration::from_secs(5);

    /// A fresh "scan running" flag per test, so parallel tests do not share one.
    fn flag() -> &'static AtomicBool {
        Box::leak(Box::new(AtomicBool::new(false)))
    }

    #[test]
    fn work_inside_the_budget_returns_its_result() {
        assert_eq!(run_with_budget(LONG, flag(), || Ok(42)).unwrap(), 42);
    }

    #[test]
    fn work_over_the_budget_times_out_without_waiting_for_it() {
        let started = Instant::now();
        let err = run_with_budget(Duration::from_millis(50), flag(), || {
            thread::sleep(Duration::from_millis(600));
            Ok(())
        })
        .unwrap_err();
        assert_eq!(err.kind(), "timeout");
        assert!(started.elapsed() < Duration::from_millis(450));
    }

    #[test]
    fn a_new_scan_is_refused_while_a_timed_out_one_still_runs_then_allowed() {
        let busy = flag();
        let (release, wait) = mpsc::channel::<()>();
        let err = run_with_budget(Duration::from_millis(20), busy, move || {
            wait.recv().ok();
            Ok(0)
        })
        .unwrap_err();
        assert_eq!(err.kind(), "timeout");
        assert_eq!(
            run_with_budget(LONG, busy, || Ok(1)).unwrap_err().kind(),
            "scan_busy"
        );
        release.send(()).unwrap();
        let deadline = Instant::now() + Duration::from_secs(2);
        while busy.load(Ordering::SeqCst) && Instant::now() < deadline {
            thread::sleep(Duration::from_millis(1));
        }
        assert_eq!(run_with_budget(LONG, busy, || Ok(2)).unwrap(), 2);
    }

    #[test]
    fn back_to_back_scans_are_never_refused_as_busy() {
        let busy = flag();
        for i in 0..50 {
            assert_eq!(run_with_budget(LONG, busy, move || Ok(i)).unwrap(), i);
        }
    }

    #[test]
    fn a_panicking_scan_reports_an_error_and_frees_the_slot() {
        let busy = flag();
        let err = run_with_budget(LONG, busy, || -> Result<(), AppError> {
            panic!("simulated failure inside the scan")
        })
        .unwrap_err();
        assert_eq!(err.kind(), "scan_failed");
        assert!(!busy.load(Ordering::SeqCst));
    }

    #[test]
    fn an_adapter_failure_is_passed_through() {
        let fake = Fake {
            fail: true,
            ..Fake::default()
        };
        let err = scan_at(&fake, at(0)).unwrap_err();
        assert_eq!(err.kind(), "scan_failed");
    }

    #[test]
    fn timestamps_are_rfc3339_utc_to_the_second() {
        assert_eq!(rfc3339_utc(at(0)), "1970-01-01T00:00:00Z");
        assert_eq!(rfc3339_utc(at(951_868_800)), "2000-03-01T00:00:00Z");
        assert_eq!(rfc3339_utc(at(1_709_251_199)), "2024-02-29T23:59:59Z");
        assert_eq!(
            rfc3339_utc(at(1_795_867_200) + Duration::from_millis(999)),
            "2026-11-28T12:00:00Z"
        );
    }
}
