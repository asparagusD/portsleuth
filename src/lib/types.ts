// IPC contract types, mirroring src-tauri/src/models.rs and errors.rs (shapes from
// docs/SPEC.md §7). null always means "could not be read", never a guess.

/** Reply to the `ping` command. */
export interface PingResponse {
  ok: true;
  platform: 'windows' | 'linux';
  version: string;
}

/** How much process metadata could be read for a socket (CLAUDE.md "Metadata status"). */
export type MetadataStatus = 'available' | 'partial' | 'permission_denied' | 'unknown';

/**
 * (pid, startTime, exePath) captured at scan time and re-checked right before terminating
 * (CLAUDE.md constraint 3). Present only when all three parts were read.
 */
export interface ProcessIdentity {
  pid: number;
  startTime: string;
  exePath: string;
}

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
  /** RFC 3339 UTC, to the second. */
  startTime: string | null;
  metadataStatus: MetadataStatus;
  processIdentity: ProcessIdentity | null;
}

/** Reply to `scan_listening_ports`. */
export interface ScanResult {
  sockets: ListeningSocket[];
  scannedAt: string;
  platform: 'windows' | 'linux' | 'macos' | 'unknown';
  warnings: string[];
  /** Wall-clock time of the whole scan, in milliseconds (added in C4.4). */
  durationMs: number;
}

/** Process fields for the details panel (SPEC §5.4), looked up by PID. */
export interface ProcessDetails {
  pid: number;
  processName: string | null;
  executablePath: string | null;
  user: string | null;
  parentPid: number | null;
  startTime: string | null;
  metadataStatus: MetadataStatus;
  processIdentity: ProcessIdentity | null;
}

/** Outcome of an action such as terminating a process. */
export interface OperationResult {
  success: boolean;
  message: string;
}

/**
 * Error kinds. `not_implemented`, `scan_failed`, `timeout` (scan over its 5 s budget) and
 * `scan_busy` (a timed-out scan is still running) come from the Rust `AppError`; `ipc` is
 * frontend-only and covers bridge failures that never reached a command (unknown command,
 * denied permission).
 */
export type AppErrorKind = 'not_implemented' | 'scan_failed' | 'timeout' | 'scan_busy' | 'ipc';

/** Every failed api.ts call rejects with this shape. */
export interface AppError {
  kind: AppErrorKind;
  message: string;
}
