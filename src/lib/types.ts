// IPC contract types. They mirror src-tauri/src/models.rs and errors.rs; keep both in sync.

/** Reply to the `ping` command. */
export interface PingResponse {
  ok: true;
  platform: 'windows' | 'linux';
  version: string;
}

/**
 * Error kinds. `not_implemented` comes from the Rust `AppError`; `ipc` is frontend-only and
 * covers bridge failures that never reached a command (unknown command, denied permission).
 */
export type AppErrorKind = 'not_implemented' | 'ipc';

/** Every failed api.ts call rejects with this shape. */
export interface AppError {
  kind: AppErrorKind;
  message: string;
}
