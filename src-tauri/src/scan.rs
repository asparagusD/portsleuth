//! Turns what the platform adapter reports into the `ScanResult` sent to the frontend.

use std::time::{SystemTime, UNIX_EPOCH};

use crate::errors::AppError;
use crate::models::{ListeningSocket, MetadataStatus, ScanResult};
use crate::platform::{PlatformAdapter, RawListener};

/// Shown until process metadata is read (C2.3): the empty fields are honest, not a failure.
pub const METADATA_PENDING: &str =
    "Process details are not read yet; only ports, addresses and PIDs are shown.";

/// One scan now. Blocking: callers run it off the UI thread.
pub fn scan(adapter: &impl PlatformAdapter) -> Result<ScanResult, AppError> {
    scan_at(adapter, SystemTime::now())
}

/// One scan stamped with `now`. Every listener becomes a socket, none is dropped.
pub fn scan_at(adapter: &impl PlatformAdapter, now: SystemTime) -> Result<ScanResult, AppError> {
    let sockets = adapter
        .list_listeners()?
        .into_iter()
        .map(socket_without_metadata)
        .collect();
    Ok(ScanResult {
        sockets,
        scanned_at: rfc3339_utc(now),
        platform: adapter.platform(),
        warnings: vec![METADATA_PENDING.to_owned()],
    })
}

/// The PID is known from the socket table; every process field stays `None` for now.
fn socket_without_metadata(l: RawListener) -> ListeningSocket {
    ListeningSocket {
        pid: Some(l.pid),
        ..ListeningSocket::bare(&l.local_address, l.port, MetadataStatus::Unknown)
    }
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
    use crate::models::{MetadataStatus, Platform};
    use crate::platform::{PlatformAdapter, RawListener};
    use std::time::{Duration, UNIX_EPOCH};

    struct Fake(Result<Vec<RawListener>, ()>);

    impl PlatformAdapter for Fake {
        fn platform(&self) -> Platform {
            Platform::Windows
        }
        fn list_listeners(&self) -> Result<Vec<RawListener>, AppError> {
            self.0.clone().map_err(|()| AppError::ScanFailed {
                reason: "fake failure".to_owned(),
            })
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

    #[test]
    fn every_listener_becomes_a_socket_with_its_pid_and_no_invented_metadata() {
        let fake = Fake(Ok(vec![
            raw("0.0.0.0", 3000, 18452),
            raw("::", 3000, 18452),
            raw("0.0.0.0", 445, 4),
        ]));
        let result = scan_at(&fake, at(1_795_867_200)).unwrap();
        assert_eq!(result.platform, Platform::Windows);
        assert_eq!(result.scanned_at, "2026-11-28T12:00:00Z");
        let got: Vec<_> = result
            .sockets
            .iter()
            .map(|s| (s.local_address.as_str(), s.port, s.pid))
            .collect();
        assert_eq!(
            got,
            [
                ("0.0.0.0", 3000, Some(18452)),
                ("::", 3000, Some(18452)),
                ("0.0.0.0", 445, Some(4))
            ]
        );
        for s in &result.sockets {
            assert_eq!(s.metadata_status, MetadataStatus::Unknown);
            assert_eq!(
                (
                    &s.process_name,
                    &s.executable_path,
                    &s.user,
                    s.parent_pid,
                    &s.start_time
                ),
                (&None, &None, &None, None, &None)
            );
            assert_eq!(s.process_identity, None);
        }
        assert_eq!(result.warnings, [METADATA_PENDING]);
    }

    #[test]
    fn an_adapter_failure_is_passed_through() {
        let err = scan_at(&Fake(Err(())), at(0)).unwrap_err();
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
