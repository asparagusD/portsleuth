//! Data sent across the IPC bridge. Field names are camelCase on the wire and mirrored in
//! `src/lib/types.ts`. Shapes follow docs/SPEC.md §7. `None` always means "could not be read";
//! nothing is filled in with a guess (CLAUDE.md constraint 5).

use serde::{Deserialize, Serialize};

/// Reply to `ping`: proves the bridge works and names the backend.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PingResponse {
    pub ok: bool,
    pub platform: &'static str,
    pub version: &'static str,
}

/// Transport protocol. Only TCP is scanned.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
pub enum Protocol {
    #[serde(rename = "TCP")]
    Tcp,
}

/// Socket state. Only listening sockets are scanned.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
pub enum SocketState {
    #[serde(rename = "LISTENING")]
    Listening,
}

/// Which OS produced a scan.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Platform {
    Windows,
    Linux,
    Macos,
    Unknown,
}

/// How much process metadata could be read (CLAUDE.md "Metadata status").
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum MetadataStatus {
    /// Every field was read.
    Available,
    /// Some fields could not be read.
    Partial,
    /// Windows refused access to the process.
    PermissionDenied,
    /// No PID, or the process was gone before it could be read.
    Unknown,
}

/// The (pid, startTime, exePath) captured at scan time and re-checked right before
/// terminating (CLAUDE.md constraint 3). It exists only when all three parts were read.
/// Deserialize is for the terminate command, which receives it back from the frontend.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProcessIdentity {
    pub pid: u32,
    pub start_time: String,
    pub exe_path: String,
}

impl ProcessIdentity {
    /// Returns an identity only when the PID, start time and path were all read.
    pub fn from_parts(
        pid: Option<u32>,
        start_time: Option<&str>,
        exe_path: Option<&str>,
    ) -> Option<Self> {
        Some(Self {
            pid: pid?,
            start_time: start_time?.to_owned(),
            exe_path: exe_path?.to_owned(),
        })
    }
}

/// One OS TCP endpoint in LISTEN state.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ListeningSocket {
    pub protocol: Protocol,
    pub local_address: String,
    pub port: u16,
    pub state: SocketState,
    pub pid: Option<u32>,
    pub process_name: Option<String>,
    pub executable_path: Option<String>,
    pub user: Option<String>,
    pub parent_pid: Option<u32>,
    /// RFC 3339 UTC, to the second.
    pub start_time: Option<String>,
    pub metadata_status: MetadataStatus,
    pub process_identity: Option<ProcessIdentity>,
}

impl ListeningSocket {
    /// A socket with no process data yet: every metadata field `None`.
    pub fn bare(local_address: &str, port: u16, metadata_status: MetadataStatus) -> Self {
        Self {
            protocol: Protocol::Tcp,
            local_address: local_address.to_owned(),
            port,
            state: SocketState::Listening,
            pid: None,
            process_name: None,
            executable_path: None,
            user: None,
            parent_pid: None,
            start_time: None,
            metadata_status,
            process_identity: None,
        }
    }
}

/// Reply to `scan_listening_ports`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScanResult {
    pub sockets: Vec<ListeningSocket>,
    /// RFC 3339 UTC.
    pub scanned_at: String,
    pub platform: Platform,
    pub warnings: Vec<String>,
    /// Wall-clock time of the whole scan (listeners plus metadata), in milliseconds.
    pub duration_ms: u64,
}

/// Process fields for the details panel (SPEC §5.4), looked up by PID.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProcessDetails {
    pub pid: u32,
    pub process_name: Option<String>,
    pub executable_path: Option<String>,
    pub user: Option<String>,
    pub parent_pid: Option<u32>,
    pub start_time: Option<String>,
    pub metadata_status: MetadataStatus,
    pub process_identity: Option<ProcessIdentity>,
    /// One plain-language line per field that could not be read, in panel order.
    pub limitations: Vec<String>,
    /// Whether the panel offers Terminate…, from the guard's own rules on the process as read
    /// now. Only a hint: `terminate_process` checks everything again right before acting.
    pub termination: TerminationTier,
}

/// What the details panel may offer (Resolution 6 tiers, refined by the guard's refusals).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum TerminationTier {
    /// The guard would allow it.
    Allowed,
    /// Allowed, but a service account's process or one under the Windows directory: the dialog
    /// adds the service-process warning.
    Caution,
    /// PID 0/4 or a critical System32 process.
    Protected,
    /// PortSleuth itself or a process it started (its WebView2 child, for example).
    PortsleuthProcess,
    /// Runs at a higher Windows integrity level than PortSleuth.
    MorePrivileged,
    /// PortSleuth could not compare the process's privileges with its own.
    PrivilegeUnknown,
    /// The start time or path cannot be read, so the identity cannot be confirmed.
    Unverifiable,
}

/// What a terminate request ended in, for the UI to pick its toast without reading the text.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Outcome {
    Terminated,
    StillExiting,
    AccessDenied,
    AlreadyExited,
    IdentityChanged,
    /// PID 0/4, a critical Windows process, or PortSleuth itself.
    Protected,
    Failed,
}

/// Outcome of an action such as terminating a process. `outcome` was added in C6.4 to SPEC
/// §7's `{ success, message }` so the UI never parses `message`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OperationResult {
    pub success: bool,
    pub outcome: Outcome,
    pub message: String,
    /// The raw Windows text and code behind a `failed` outcome, shown only on request (C7.1).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub detail: Option<String>,
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn node_identity() -> ProcessIdentity {
        ProcessIdentity {
            pid: 18452,
            start_time: "2026-11-28T09:14:03Z".to_owned(),
            exe_path: r"C:\Program Files\nodejs\node.exe".to_owned(),
        }
    }

    fn node_socket() -> ListeningSocket {
        ListeningSocket {
            protocol: Protocol::Tcp,
            local_address: "::".to_owned(),
            port: 3000,
            state: SocketState::Listening,
            pid: Some(18452),
            process_name: Some("node.exe".to_owned()),
            executable_path: Some(r"C:\Program Files\nodejs\node.exe".to_owned()),
            user: Some(r"HOST\dev".to_owned()),
            parent_pid: Some(9120),
            start_time: Some("2026-11-28T09:14:03Z".to_owned()),
            metadata_status: MetadataStatus::Available,
            process_identity: Some(node_identity()),
        }
    }

    #[test]
    fn listening_socket_serializes_to_exact_keys_and_strings() {
        assert_eq!(
            serde_json::to_string(&node_socket()).unwrap(),
            concat!(
                r#"{"protocol":"TCP","localAddress":"::","port":3000,"state":"LISTENING","#,
                r#""pid":18452,"processName":"node.exe","#,
                r#""executablePath":"C:\\Program Files\\nodejs\\node.exe","user":"HOST\\dev","#,
                r#""parentPid":9120,"startTime":"2026-11-28T09:14:03Z","#,
                r#""metadataStatus":"available","processIdentity":{"pid":18452,"#,
                r#""startTime":"2026-11-28T09:14:03Z","#,
                r#""exePath":"C:\\Program Files\\nodejs\\node.exe"}}"#
            )
        );
    }

    #[test]
    fn socket_without_metadata_serializes_nulls_not_guesses() {
        let socket = ListeningSocket {
            pid: Some(3120),
            ..ListeningSocket::bare("0.0.0.0", 5432, MetadataStatus::PermissionDenied)
        };
        assert_eq!(
            serde_json::to_value(&socket).unwrap(),
            json!({
                "protocol": "TCP", "localAddress": "0.0.0.0", "port": 5432,
                "state": "LISTENING", "pid": 3120, "processName": null,
                "executablePath": null, "user": null, "parentPid": null, "startTime": null,
                "metadataStatus": "permission_denied", "processIdentity": null
            })
        );
    }

    #[test]
    fn metadata_status_uses_snake_case_strings() {
        let all = [
            MetadataStatus::Available,
            MetadataStatus::Partial,
            MetadataStatus::PermissionDenied,
            MetadataStatus::Unknown,
        ];
        assert_eq!(
            serde_json::to_string(&all).unwrap(),
            r#"["available","partial","permission_denied","unknown"]"#
        );
    }

    #[test]
    fn scan_result_serializes_to_exact_keys() {
        let result = ScanResult {
            sockets: vec![],
            scanned_at: "2026-11-28T12:00:00Z".to_owned(),
            platform: Platform::Windows,
            warnings: vec!["IPv6 table unavailable".to_owned()],
            duration_ms: 41,
        };
        assert_eq!(
            serde_json::to_string(&result).unwrap(),
            r#"{"sockets":[],"scannedAt":"2026-11-28T12:00:00Z","platform":"windows","warnings":["IPv6 table unavailable"],"durationMs":41}"#
        );
        let names: Vec<_> = [
            Platform::Windows,
            Platform::Linux,
            Platform::Macos,
            Platform::Unknown,
        ]
        .iter()
        .map(|p| serde_json::to_string(p).unwrap())
        .collect();
        assert_eq!(
            names,
            [r#""windows""#, r#""linux""#, r#""macos""#, r#""unknown""#]
        );
    }

    #[test]
    fn process_details_and_operation_result_serialize_to_exact_keys() {
        let details = ProcessDetails {
            pid: 4,
            process_name: Some("System".to_owned()),
            executable_path: None,
            user: None,
            parent_pid: Some(0),
            start_time: None,
            metadata_status: MetadataStatus::Partial,
            process_identity: None,
            limitations: vec!["User unavailable: denied.".to_owned()],
            termination: TerminationTier::Protected,
        };
        assert_eq!(
            serde_json::to_string(&details).unwrap(),
            concat!(
                r#"{"pid":4,"processName":"System","executablePath":null,"user":null,"#,
                r#""parentPid":0,"startTime":null,"metadataStatus":"partial","#,
                r#""processIdentity":null,"limitations":["User unavailable: denied."],"#,
                r#""termination":"protected"}"#
            )
        );
        let tiers: Vec<String> = [
            TerminationTier::Allowed,
            TerminationTier::Caution,
            TerminationTier::Protected,
            TerminationTier::PortsleuthProcess,
            TerminationTier::MorePrivileged,
            TerminationTier::PrivilegeUnknown,
            TerminationTier::Unverifiable,
        ]
        .iter()
        .map(|t| serde_json::to_string(t).unwrap())
        .collect();
        assert_eq!(
            tiers,
            [
                r#""allowed""#,
                r#""caution""#,
                r#""protected""#,
                r#""portsleuth_process""#,
                r#""more_privileged""#,
                r#""privilege_unknown""#,
                r#""unverifiable""#
            ]
        );
        let op = OperationResult {
            success: false,
            outcome: Outcome::IdentityChanged,
            message: "Nothing was terminated.".to_owned(),
            detail: None,
        };
        // No `detail` key at all when there is none.
        assert_eq!(
            serde_json::to_string(&op).unwrap(),
            r#"{"success":false,"outcome":"identity_changed","message":"Nothing was terminated."}"#
        );
        let failed = OperationResult {
            success: false,
            outcome: Outcome::Failed,
            message: "Windows could not terminate it.".to_owned(),
            detail: Some("TerminateProcess failed (0x80070006)".to_owned()),
        };
        assert_eq!(
            serde_json::to_string(&failed).unwrap(),
            r#"{"success":false,"outcome":"failed","message":"Windows could not terminate it.","detail":"TerminateProcess failed (0x80070006)"}"#
        );
        let kinds = [
            (Outcome::Terminated, "terminated"),
            (Outcome::StillExiting, "still_exiting"),
            (Outcome::AccessDenied, "access_denied"),
            (Outcome::AlreadyExited, "already_exited"),
            (Outcome::Protected, "protected"),
            (Outcome::Failed, "failed"),
        ];
        for (kind, text) in kinds {
            assert_eq!(serde_json::to_value(kind).unwrap(), json!(text));
        }
    }

    #[test]
    fn identity_exists_only_when_every_part_was_read() {
        let start = Some("2026-11-28T09:14:03Z");
        let exe = Some(r"C:\Program Files\nodejs\node.exe");
        assert_eq!(
            ProcessIdentity::from_parts(Some(18452), start, exe),
            Some(node_identity())
        );
        assert_eq!(ProcessIdentity::from_parts(None, start, exe), None);
        assert_eq!(ProcessIdentity::from_parts(Some(18452), None, exe), None);
        assert_eq!(ProcessIdentity::from_parts(Some(18452), start, None), None);
    }

    #[test]
    fn identity_round_trips_from_the_frontend_shape() {
        let json = r#"{"pid":18452,"startTime":"2026-11-28T09:14:03Z","exePath":"C:\\Program Files\\nodejs\\node.exe"}"#;
        let parsed: ProcessIdentity = serde_json::from_str(json).unwrap();
        assert_eq!(parsed, node_identity());
        assert_eq!(serde_json::to_string(&parsed).unwrap(), json);
    }
}
