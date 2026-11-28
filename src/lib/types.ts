// IPC contract types. PingResponse and AppError mirror src-tauri/src/models.rs and errors.rs;
// ListeningSocket and ScanResult follow docs/SPEC.md §7 and get their Rust side in C2.1.

/** Reply to the `ping` command. */
export interface PingResponse {
  ok: true;
  platform: 'windows' | 'linux';
  version: string;
}

/** How much process metadata could be read for a socket (CLAUDE.md "Metadata status"). */
export type MetadataStatus = 'available' | 'partial' | 'permission_denied' | 'unknown';

/** One OS TCP endpoint in LISTEN state. null means the value could not be read. */
export interface ListeningSocket {
  protocol: 'TCP';
  localAddress: string;
  port: number;
  state: 'LISTENING';
  pid: number | null;
  processName: string | null;
  executablePath: string | null;
  user: string | null;
  parentPid: number | null;
  startTime: string | null;
  metadataStatus: MetadataStatus;
}

/** Reply to `scan_listening_ports`. */
export interface ScanResult {
  sockets: ListeningSocket[];
  scannedAt: string;
  platform: 'windows' | 'linux' | 'macos' | 'unknown';
  warnings: string[];
}

/**
 * Error kinds. `not_implemented` and `scan_failed` come from the Rust `AppError`; `ipc` is
 * frontend-only and covers bridge failures that never reached a command (unknown command,
 * denied permission).
 */
export type AppErrorKind = 'not_implemented' | 'scan_failed' | 'ipc';

/** Every failed api.ts call rejects with this shape. */
export interface AppError {
  kind: AppErrorKind;
  message: string;
}
