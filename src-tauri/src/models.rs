//! Data sent across the IPC bridge. Field names are camelCase on the wire and mirrored in
//! `src/lib/types.ts`.

use serde::Serialize;

/// Reply to `ping`: proves the bridge works and names the backend.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PingResponse {
    pub ok: bool,
    pub platform: &'static str,
    pub version: &'static str,
}
