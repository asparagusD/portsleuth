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
  /** One plain-language line per field that could not be read, in panel order. */
  limitations: string[];
  /** Whether the panel offers Terminate… (the guard's rules); terminate checks again. */
  termination: TerminationTier;
}

/** Rust `TerminationTier`: Resolution 6's tiers, refined by the guard's refusals. */
export type TerminationTier =
  | 'allowed'
  | 'caution'
  | 'protected'
  | 'portsleuth_process'
  | 'more_privileged'
  | 'privilege_unknown'
  | 'unverifiable';

/** What a terminate request ended in (Rust `Outcome`), so the UI never parses `message`. */
export type TerminateOutcome =
  | 'terminated'
  | 'still_exiting'
  | 'access_denied'
  | 'already_exited'
  | 'identity_changed'
  /** PID 0/4, a critical Windows process, or PortSleuth itself. */
  | 'protected'
  | 'failed';

/**
 * Outcome of an action such as terminating a process. `outcome` was added in C6.4 to SPEC
 * §7's { success, message }; `success` is true only for a confirmed exit.
 */
export interface OperationResult {
  success: boolean;
  outcome: TerminateOutcome;
  message: string;
  /** The Windows call, text and code behind a `failed` outcome; shown only under Details. */
  detail?: string;
}

/**
 * Error kinds. `not_implemented`, `scan_failed`, `timeout` (scan over its 5 s budget),
 * `scan_busy` (a timed-out scan is still running), `invalid_pid` (details asked for PID 0),
 * `process_not_found` (the process is gone) and `internal` come from the Rust `AppError`;
 * `ipc` is frontend-only and covers bridge failures that never reached a command (unknown
 * command, denied permission).
 */
export type AppErrorKind =
  | 'not_implemented'
  | 'scan_failed'
  | 'timeout'
  | 'scan_busy'
  | 'invalid_pid'
  | 'process_not_found'
  | 'internal'
  | 'ipc';

/** Every failed api.ts call rejects with this shape. */
export interface AppError {
  kind: AppErrorKind;
  /** What happened and why, when known, in plain words; never an OS code (C7.1). */
  message: string;
  /** The raw OS text, code or panic message, when there is one; shown only under Details. */
  detail?: string;
}
