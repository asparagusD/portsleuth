// The only module that talks to the Rust backend (CLAUDE.md constraint 4; ESLint enforces it).
// Each export wraps one Tauri command and rejects with an AppError, never a raw value.
import { invoke } from '@tauri-apps/api/core';
import type { AppError, PingResponse } from './types';

function isAppError(value: unknown): value is AppError {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as AppError).kind === 'string' &&
    typeof (value as AppError).message === 'string'
  );
}

/** Backend errors pass through; anything else is a bridge failure. */
function toAppError(reason: unknown): AppError {
  if (isAppError(reason)) return reason;
  return { kind: 'ipc', message: reason instanceof Error ? reason.message : String(reason) };
}

// Each wrapper keeps a literal invoke('<command>') so the repo graph can link it to Rust.
function guard<T>(pending: Promise<T>): Promise<T> {
  return pending.catch((reason: unknown) => {
    throw toAppError(reason);
  });
}

/** Checks the bridge and reports the backend platform and version. */
export function ping(): Promise<PingResponse> {
  return guard(invoke<PingResponse>('ping'));
}
