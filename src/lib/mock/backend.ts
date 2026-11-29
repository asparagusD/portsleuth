// Browser stand-in for the Rust commands, used only by api.ts under `npm run dev` outside
// Tauri. Never bundled into builds (import.meta.env.DEV gate in api.ts; checked by
// tools/check_no_mock.mjs). Pick a fixture with ?fixture=empty|error|large|flaky|edge. `flaky`
// answers the first scan with the default data and fails every later one, to show that a
// failed refresh keeps the last results; `edge` has extreme values (long names and paths,
// unicode, port 65535, a huge PID, many addresses). With error or flaky,
// ?error=timeout|busy|internal|ipc picks the scan error (default: scan_failed with an OS code).
// ?terminate=denied|exited|changed|protected|still|failed forces that
// terminate outcome; without it, a fixture process whose identity matches is "terminated"
// (it stays in later scans: the mock keeps no state). ?hold=scan keeps the first scan loading.
import type {
  AppError,
  OperationResult,
  PingResponse,
  ProcessDetails,
  ProcessIdentity,
  ScanResult,
  TerminateOutcome,
} from '../types';
import { detailsFixture, type FixtureName, scanFixture } from './fixtures';

/** Artificial latency so loading states are visible. */
export const MOCK_DELAY_MS = 300;

function delay(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, MOCK_DELAY_MS));
}

function currentFixture(): FixtureName {
  const name = new URLSearchParams(window.location.search).get('fixture');
  return name === 'empty' ||
    name === 'error' ||
    name === 'large' ||
    name === 'flaky' ||
    name === 'edge'
    ? name
    : 'default';
}

/** The Rust AppError texts (errors.rs), so every error state can be seen in the browser. */
function scanError(): AppError {
  switch (new URLSearchParams(window.location.search).get('error')) {
    case 'timeout':
      return {
        kind: 'timeout',
        message: 'The scan did not finish within 5 seconds, so PortSleuth stopped waiting for it.',
      };
    case 'busy':
      return {
        kind: 'scan_busy',
        message:
          'An earlier scan that ran too long is still finishing, so a new one was not started.',
      };
    case 'internal':
      return {
        kind: 'scan_failed',
        message: 'The scan stopped before it finished because of an internal error in PortSleuth.',
        detail: 'The scan worker stopped without an answer. (mock)',
      };
    case 'ipc':
      return {
        kind: 'ipc',
        message: 'PortSleuth’s window could not reach its backend.',
        detail: 'Command scan_listening_ports not found (mock)',
      };
    default:
      return {
        kind: 'scan_failed',
        message: 'Windows did not return the list of listening ports.',
        detail: 'GetExtendedTcpTable (IPv4) failed with Windows error 87. (mock)',
      };
  }
}

export async function ping(): Promise<PingResponse> {
  await delay();
  return { ok: true, platform: 'windows', version: '0.1.0-mock' };
}

/** A browser tab has no minimised state of its own; the page's visibility stands in for it. */
export async function isMainWindowMinimized(): Promise<boolean> {
  return document.visibilityState === 'hidden';
}

let scansAnswered = 0;

/** RFC 3339 UTC to the second, like the Rust backend. */
function nowStamp(): string {
  return new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
}

export async function scanListeningPorts(): Promise<ScanResult> {
  // ?hold=scan never answers, so the initial loading state can be inspected and captured.
  if (new URLSearchParams(window.location.search).get('hold') === 'scan') {
    return new Promise<ScanResult>(() => {});
  }
  await delay();
  const fixture = currentFixture();
  scansAnswered += 1;
  if (fixture === 'error' || (fixture === 'flaky' && scansAnswered > 1)) throw scanError();
  // Stamped now, so the relative "Last refreshed" age is meaningful in the browser.
  return {
    ...scanFixture(fixture === 'flaky' ? 'default' : fixture),
    scannedAt: nowStamp(),
  };
}

/** Details from the current fixture's sockets, with the Rust error kinds for 0 and unknown PIDs. */
export async function getProcessDetails(pid: number): Promise<ProcessDetails> {
  await delay();
  const fixture = currentFixture();
  const details =
    pid === 0
      ? null
      : detailsFixture(fixture === 'error' || fixture === 'flaky' ? 'default' : fixture, pid);
  if (details) return details;
  const error: AppError =
    pid === 0
      ? {
          kind: 'invalid_pid',
          message: 'PID 0 is a Windows placeholder, not a program, so it has no details to read.',
        }
      : {
          kind: 'process_not_found',
          message: `No process with PID ${pid} is running. It probably exited after the last scan.`,
        };
  throw error;
}

/** The Rust messages (commands/terminate.rs), so the UI can be checked against real text. */
export async function terminateProcess(
  pid: number,
  expected: ProcessIdentity,
): Promise<OperationResult> {
  await delay();
  const name = expected.exePath.split('\\').pop() ?? expected.exePath;
  const fail = (outcome: TerminateOutcome, message: string): OperationResult => ({
    success: false,
    outcome,
    message,
  });
  const exited = fail(
    'already_exited',
    `${name} (PID ${pid}) is no longer running, so there was nothing to terminate.`,
  );
  const changed = fail(
    'identity_changed',
    `PID ${pid} now belongs to a different process than the one you selected. Nothing was terminated.`,
  );
  switch (new URLSearchParams(window.location.search).get('terminate')) {
    case 'denied':
      return fail(
        'access_denied',
        `Windows denied access to terminate ${name} (PID ${pid}). It belongs to another user or runs with higher privileges, and PortSleuth does not elevate itself. To end it, use a tool running as that user or as administrator.`,
      );
    case 'exited':
      return exited;
    case 'changed':
      return changed;
    case 'protected':
      return fail(
        'protected',
        `${name} (PID ${pid}) is a protected Windows process. PortSleuth never terminates it.`,
      );
    case 'failed':
      return {
        ...fail(
          'failed',
          `Windows could not terminate ${name} (PID ${pid}). Nothing else was tried. Refresh to see whether it is still running.`,
        ),
        detail: 'TerminateProcess failed: The handle is invalid. (0x80070006) (mock)',
      };
    case 'still':
      return fail(
        'still_exiting',
        `Windows accepted the request to terminate ${name} (PID ${pid}), but it was still running after 2 seconds. Refresh to check again.`,
      );
  }
  if (pid !== expected.pid) return changed;
  const fixture = currentFixture();
  const sockets = scanFixture(
    fixture === 'error' || fixture === 'flaky' ? 'default' : fixture,
  ).sockets;
  const current = sockets.find((s) => s.pid === pid)?.processIdentity;
  if (!sockets.some((s) => s.pid === pid)) return exited;
  const same =
    current?.startTime === expected.startTime &&
    current.exePath.toLowerCase() === expected.exePath.toLowerCase();
  return same
    ? { success: true, outcome: 'terminated', message: `Terminated ${name} (PID ${pid}).` }
    : changed;
}
