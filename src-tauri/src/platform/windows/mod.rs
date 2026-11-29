//! Windows adapter. Listening sockets come from the IP Helper API (`GetExtendedTcpTable`
//! with the listener table class, once for AF_INET and once for AF_INET6); no shell, no
//! PowerShell, no netstat. Process metadata lives in `metadata.rs`.

mod metadata;
mod terminate;

use std::collections::HashMap;
use std::mem::{offset_of, size_of};
use std::net::{Ipv4Addr, Ipv6Addr};

use windows::Win32::Foundation::{ERROR_INSUFFICIENT_BUFFER, NO_ERROR};
use windows::Win32::NetworkManagement::IpHelper::{
    GetExtendedTcpTable, MIB_TCP_STATE_LISTEN, MIB_TCP6ROW_OWNER_PID, MIB_TCP6TABLE_OWNER_PID,
    MIB_TCPROW_OWNER_PID, MIB_TCPTABLE_OWNER_PID, TCP_TABLE_OWNER_PID_LISTENER,
};
use windows::Win32::Networking::WinSock::{ADDRESS_FAMILY, AF_INET, AF_INET6};

use super::{PlatformAdapter, ProcessFacts, ProcessTerminator, RawListener, TerminateOutcome};
use crate::errors::{AppError, ScanProblem};
use crate::models::Platform;
use crate::terminate_guard::{DenyReason, ProcessSnapshot};

/// Platform name reported to the frontend.
pub const NAME: &str = "windows";

/// Windows is the supported target, so the adapter is always available.
pub fn ensure_supported() -> Result<(), AppError> {
    Ok(())
}

/// Windows backend.
pub struct WindowsAdapter;

impl PlatformAdapter for WindowsAdapter {
    fn platform(&self) -> Platform {
        Platform::Windows
    }

    fn list_listeners(&self) -> Result<Vec<RawListener>, AppError> {
        list_listeners()
    }

    fn process_metadata(&self, pids: &[u32]) -> HashMap<u32, ProcessFacts> {
        metadata::process_metadata(pids)
    }

    fn termination_snapshot(&self, pid: u32) -> Option<ProcessSnapshot> {
        terminate::read_snapshot(pid)
    }
}

impl ProcessTerminator for WindowsAdapter {
    fn terminate(
        &self,
        pid: u32,
        check: &dyn Fn(Option<ProcessSnapshot>) -> Result<(), DenyReason>,
    ) -> Result<TerminateOutcome, AppError> {
        Ok(terminate::terminate(pid, check))
    }
}

/// Every listening TCP socket, IPv4 then IPv6. If either table cannot be read, the whole
/// call fails, so the UI keeps its last good list instead of showing half of the sockets.
pub fn list_listeners() -> Result<Vec<RawListener>, AppError> {
    let v4 = fetch_table(AF_INET, "IPv4")?;
    let v6 = fetch_table(AF_INET6, "IPv6")?;
    let mut out = v4_listeners(&read_rows::<MIB_TCPROW_OWNER_PID>(
        &v4,
        V4_ROWS_OFFSET,
        "IPv4",
    )?);
    out.extend(v6_listeners(&read_rows::<MIB_TCP6ROW_OWNER_PID>(
        &v6,
        V6_ROWS_OFFSET,
        "IPv6",
    )?));
    Ok(out)
}

const V4_ROWS_OFFSET: usize = offset_of!(MIB_TCPTABLE_OWNER_PID, table);
const V6_ROWS_OFFSET: usize = offset_of!(MIB_TCP6TABLE_OWNER_PID, table);
/// First buffer size; enough for a few hundred rows, so one call usually suffices.
const INITIAL_BYTES: usize = 16 * 1024;
/// Extra room on a retry, for sockets opened between the size query and the read.
const GROWTH_SLACK_BYTES: usize = 4 * 1024;
const MAX_ATTEMPTS: usize = 5;

/// Reads one listener table into an 8-byte-aligned buffer, growing it when Windows says it
/// is too small (the table can grow between calls, hence the retry limit).
fn fetch_table(family: ADDRESS_FAMILY, label: &str) -> Result<Vec<u64>, AppError> {
    let mut buf = vec![0u64; INITIAL_BYTES / 8];
    for _ in 0..MAX_ATTEMPTS {
        let mut size = u32::try_from(buf.len() * 8).unwrap_or(u32::MAX);
        // SAFETY: `buf` is a live, writable allocation of at least `size` bytes, and Windows
        // writes at most `size` bytes into it. No other reference to it exists during the call.
        let code = unsafe {
            GetExtendedTcpTable(
                Some(buf.as_mut_ptr().cast()),
                &mut size,
                false,
                u32::from(family.0),
                TCP_TABLE_OWNER_PID_LISTENER,
                0,
            )
        };
        if code == NO_ERROR.0 {
            return Ok(buf);
        }
        if code != ERROR_INSUFFICIENT_BUFFER.0 {
            return Err(AppError::ScanFailed {
                problem: ScanProblem::WindowsRefused,
                detail: format!("GetExtendedTcpTable ({label}) failed with Windows error {code}."),
            });
        }
        buf = vec![0u64; (size as usize + GROWTH_SLACK_BYTES).div_ceil(8)];
    }
    Err(AppError::ScanFailed {
        problem: ScanProblem::KeptChanging,
        detail: format!(
            "The {label} listener table grew on each of {MAX_ATTEMPTS} attempts to read it."
        ),
    })
}

/// Copies the rows out of a table buffer after checking that the row count Windows wrote
/// fits inside the buffer. Only called with `MIB_TCPROW_OWNER_PID` and
/// `MIB_TCP6ROW_OWNER_PID`, which the SAFETY note below relies on.
fn read_rows<Row: Copy>(
    buf: &[u64],
    rows_offset: usize,
    label: &str,
) -> Result<Vec<Row>, AppError> {
    let Some(&first_word) = buf.first() else {
        return Err(malformed(label));
    };
    // The table starts with `dwNumEntries: u32`; the buffer holds its bytes in memory order.
    let count = u32::from_ne_bytes(first_word.to_ne_bytes()[..4].try_into().unwrap()) as usize;
    let needed = count
        .checked_mul(size_of::<Row>())
        .and_then(|rows| rows.checked_add(rows_offset));
    if needed.is_none_or(|n| n > buf.len() * 8) {
        return Err(malformed(label));
    }
    // SAFETY: the rows lie inside `buf` (checked above). `buf` is 8-byte aligned and
    // `rows_offset` is the field offset of the row array, so the pointer is aligned for `Row`.
    // `Row` is a plain `repr(C)` struct of integers, valid for any bit pattern.
    let rows = unsafe {
        let first = buf.as_ptr().cast::<u8>().add(rows_offset).cast::<Row>();
        std::slice::from_raw_parts(first, count)
    };
    Ok(rows.to_vec())
}

fn malformed(label: &str) -> AppError {
    AppError::ScanFailed {
        problem: ScanProblem::Unreadable,
        detail: format!("The {label} listener table's row count does not fit its buffer."),
    }
}

/// Ports sit in the low 16 bits in network byte order.
fn port_from_row(raw: u32) -> u16 {
    u16::from_be(raw as u16)
}

/// IPv4 addresses are stored in network byte order, so the in-memory bytes are the octets.
fn ipv4_display(raw: u32) -> String {
    Ipv4Addr::from(raw.to_ne_bytes()).to_string()
}

/// Compressed form (`::`, `::1`). The scope id is not part of the address and is left out,
/// as `Get-NetTCPConnection` does.
fn ipv6_display(raw: [u8; 16]) -> String {
    Ipv6Addr::from(raw).to_string()
}

fn is_listen(state: u32) -> bool {
    i32::try_from(state).is_ok_and(|s| s == MIB_TCP_STATE_LISTEN.0)
}

fn v4_listeners(rows: &[MIB_TCPROW_OWNER_PID]) -> Vec<RawListener> {
    rows.iter()
        .filter(|r| is_listen(r.dwState))
        .map(|r| RawListener {
            local_address: ipv4_display(r.dwLocalAddr),
            port: port_from_row(r.dwLocalPort),
            pid: r.dwOwningPid,
        })
        .collect()
}

fn v6_listeners(rows: &[MIB_TCP6ROW_OWNER_PID]) -> Vec<RawListener> {
    rows.iter()
        .filter(|r| is_listen(r.dwState))
        .map(|r| RawListener {
            local_address: ipv6_display(r.ucLocalAddr),
            port: port_from_row(r.dwLocalPort),
            pid: r.dwOwningPid,
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::net::TcpListener;

    fn v4_row(state: i32, addr: [u8; 4], port: u16, pid: u32) -> MIB_TCPROW_OWNER_PID {
        MIB_TCPROW_OWNER_PID {
            dwState: state as u32,
            dwLocalAddr: u32::from_ne_bytes(addr),
            // The table stores the port in network byte order in the low 16 bits.
            dwLocalPort: u32::from(u16::from_ne_bytes(port.to_be_bytes())),
            dwOwningPid: pid,
            ..Default::default()
        }
    }

    fn v6_row(state: i32, addr: [u8; 16], port: u16, pid: u32) -> MIB_TCP6ROW_OWNER_PID {
        MIB_TCP6ROW_OWNER_PID {
            ucLocalAddr: addr,
            dwState: state as u32,
            dwLocalPort: u32::from(u16::from_ne_bytes(port.to_be_bytes())),
            dwOwningPid: pid,
            ..Default::default()
        }
    }

    const LISTEN: i32 = MIB_TCP_STATE_LISTEN.0;
    const ESTABLISHED: i32 = 5;

    #[test]
    fn port_is_read_in_network_byte_order() {
        let raw = u32::from_ne_bytes([0x0B, 0xB8, 0, 0]);
        assert_eq!(port_from_row(raw), 3000);
        // Reading the same bytes in host order would give 47115: the classic bug.
        assert_ne!(port_from_row(raw), 47115);
        assert_eq!(port_from_row(u32::from_ne_bytes([0x1F, 0x90, 0, 0])), 8080);
    }

    #[test]
    fn ipv4_addresses_become_display_strings() {
        assert_eq!(ipv4_display(u32::from_ne_bytes([0, 0, 0, 0])), "0.0.0.0");
        assert_eq!(
            ipv4_display(u32::from_ne_bytes([127, 0, 0, 1])),
            "127.0.0.1"
        );
        assert_eq!(
            ipv4_display(u32::from_ne_bytes([192, 168, 1, 20])),
            "192.168.1.20"
        );
    }

    #[test]
    fn ipv6_addresses_become_compressed_display_strings() {
        let mut loopback = [0u8; 16];
        loopback[15] = 1;
        let mut link_local = [0u8; 16];
        link_local[..2].copy_from_slice(&[0xfe, 0x80]);
        link_local[15] = 0x2a;
        assert_eq!(ipv6_display([0; 16]), "::");
        assert_eq!(ipv6_display(loopback), "::1");
        assert_eq!(ipv6_display(link_local), "fe80::2a");
    }

    #[test]
    fn only_listen_rows_are_kept_and_distinct_bindings_survive() {
        let rows = [
            v4_row(LISTEN, [0, 0, 0, 0], 3000, 18452),
            v4_row(LISTEN, [127, 0, 0, 1], 3000, 18452),
            v4_row(ESTABLISHED, [127, 0, 0, 1], 50123, 18452),
            v4_row(LISTEN, [0, 0, 0, 0], 445, 4),
        ];
        let got = v4_listeners(&rows);
        let want = [
            ("0.0.0.0", 3000, 18452),
            ("127.0.0.1", 3000, 18452),
            ("0.0.0.0", 445, 4),
        ];
        assert_eq!(got.len(), want.len());
        for (l, (addr, port, pid)) in got.iter().zip(want) {
            assert_eq!((l.local_address.as_str(), l.port, l.pid), (addr, port, pid));
        }
    }

    #[test]
    fn ipv6_rows_are_filtered_and_normalized_the_same_way() {
        let mut loopback = [0u8; 16];
        loopback[15] = 1;
        let rows = [
            v6_row(LISTEN, [0; 16], 3000, 18452),
            v6_row(ESTABLISHED, loopback, 50124, 18452),
            v6_row(LISTEN, loopback, 5173, 21036),
        ];
        let got: Vec<_> = v6_listeners(&rows)
            .into_iter()
            .map(|l| (l.local_address, l.port, l.pid))
            .collect();
        assert_eq!(
            got,
            [
                ("::".to_owned(), 3000, 18452),
                ("::1".to_owned(), 5173, 21036)
            ]
        );
    }

    #[test]
    fn a_table_claiming_more_rows_than_the_buffer_holds_is_rejected() {
        // Header says 1000 rows, but the buffer only has room for the header and one row.
        let mut buf = vec![0u64; 4];
        buf[0] = 1000;
        let err = read_rows::<MIB_TCPROW_OWNER_PID>(&buf, V4_ROWS_OFFSET, "IPv4").unwrap_err();
        assert_eq!(err.kind(), "scan_failed");
    }

    #[test]
    fn finds_our_own_ipv4_loopback_listener_with_our_pid() {
        let listener = TcpListener::bind("127.0.0.1:0").expect("bind 127.0.0.1:0");
        let port = listener.local_addr().unwrap().port();
        let found = list_listeners().expect("list listeners");
        assert!(
            found.iter().any(|l| l.port == port
                && l.local_address == "127.0.0.1"
                && l.pid == std::process::id()),
            "127.0.0.1:{port} with PID {} not in the IPv4 table",
            std::process::id()
        );
    }

    #[test]
    fn finds_our_own_ipv6_loopback_listener_with_our_pid() {
        let Ok(listener) = TcpListener::bind("[::1]:0") else {
            eprintln!("skipped: IPv6 loopback is not available on this machine");
            return;
        };
        let port = listener.local_addr().unwrap().port();
        let found = list_listeners().expect("list listeners");
        assert!(
            found
                .iter()
                .any(|l| l.port == port && l.local_address == "::1" && l.pid == std::process::id()),
            "[::1]:{port} with PID {} not in the IPv6 table",
            std::process::id()
        );
    }

    #[test]
    fn adapter_reports_windows() {
        assert_eq!(WindowsAdapter.platform(), crate::models::Platform::Windows);
    }
}
