// The only module that talks to the Rust backend (CLAUDE.md constraint 4; ESLint enforces it).
// Each export wraps one Tauri command and rejects with an AppError, never a raw value.
//
// Outside Tauri, Vite dev (`npm run dev`) answers from src/lib/mock instead. The gate is
// `import.meta.env.DEV && !isTauri()`, written inline in each wrapper: Vite replaces DEV with
// false in builds, so the mock branch and its dynamic import are dropped from every build
// (tools/check_no_mock.mjs proves it), and inside Tauri isTauri() is always true.
import { invoke, isTauri } from '@tauri-apps/api/core';
import type {
  AppError,
  OperationResult,
  PingResponse,
  ProcessDetails,
  ProcessIdentity,
  ScanResult,
} from './types';

function mockBackend() {
  return import('./mock/backend');
}

function isAppError(value: unknown): value is AppError {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as AppError).kind === 'string' &&
    typeof (value as AppError).message === 'string'
  );
}

/** Backend errors pass through; anything else is a bridge failure, its raw text kept as detail. */
function toAppError(reason: unknown): AppError {
  if (isAppError(reason)) return reason;
  return {
    kind: 'ipc',
    message: 'PortSleuth’s window could not reach its backend.',
    detail: reason instanceof Error ? reason.message : String(reason),
  };
}

// Each wrapper keeps a literal invoke('<command>') so the repo graph can link it to Rust.
function guard<T>(pending: Promise<T>): Promise<T> {
  return pending.catch((reason: unknown) => {
    throw toAppError(reason);
  });
}

/** Checks the bridge and reports the backend platform and version. */
export function ping(): Promise<PingResponse> {
  if (import.meta.env.DEV && !isTauri()) return guard(mockBackend().then((m) => m.ping()));
  return guard(invoke<PingResponse>('ping'));
}

/** Lists TCP sockets in LISTEN state with their owning processes (Rust command lands in C2). */
export function scanListeningPorts(): Promise<ScanResult> {
  if (import.meta.env.DEV && !isTauri())
    return guard(mockBackend().then((m) => m.scanListeningPorts()));
  return guard(invoke<ScanResult>('scan_listening_ports'));
}

/**
 * Fresh details of one process for the details panel. Rejects with `invalid_pid` for PID 0
 * and `process_not_found` when the process is gone.
 */
export function getProcessDetails(pid: number): Promise<ProcessDetails> {
  if (import.meta.env.DEV && !isTauri())
    return guard(mockBackend().then((m) => m.getProcessDetails(pid)));
  return guard(invoke<ProcessDetails>('get_process_details', { pid }));
}

/**
 * Whether the main window is minimised. WebView2 does not report minimising to the page
 * (document.visibilityState stays "visible"), so auto-refresh asks this before each scan.
 */
export function isMainWindowMinimized(): Promise<boolean> {
  if (import.meta.env.DEV && !isTauri())
    return guard(mockBackend().then((m) => m.isMainWindowMinimized()));
  return guard(invoke<boolean>('is_main_window_minimized'));
}

/**
 * Terminates one process the user confirmed (SPEC §5.5). Sends only the PID and the identity
 * captured at scan time; Rust re-reads the process and refuses anything that changed, is
 * protected or is PortSleuth itself. Every outcome resolves with a message to show; only a
 * bridge or internal failure rejects.
 */
export function terminateProcess(pid: number, expected: ProcessIdentity): Promise<OperationResult> {
  if (import.meta.env.DEV && !isTauri())
    return guard(mockBackend().then((m) => m.terminateProcess(pid, expected)));
  return guard(invoke<OperationResult>('terminate_process', { pid, expected }));
}
