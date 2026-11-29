// What the UI says for each AppError (C7.1, decision D1). The backend's message says what
// happened and why, when known; this adds a short title for headings and the status bar and
// the next step for where the error is shown. It never guesses a cause. The raw OS text or code
// stays in `detail`, shown only under a collapsed "Details".
import type { AppError, AppErrorKind } from './types';

/** Where the error is shown: the next step depends on what the user can do there. */
export type ErrorContext = 'scan' | 'details' | 'terminate';

export interface ErrorText {
  /** A heading: no final full stop. */
  title: string;
  /** The backend's message as a full sentence. */
  message: string;
  /** What to do next, or null when there is nothing useful to do here. */
  nextStep: string | null;
  /** Raw OS text or code for the Details disclosure, or null. */
  detail: string | null;
}

const RETRY = 'Press Retry. If it keeps failing, restart PortSleuth.';

const SCAN_TITLE: Record<AppErrorKind, string> = {
  not_implemented: 'Not available on this platform',
  scan_failed: 'Couldn’t scan listening ports',
  timeout: 'The scan took too long',
  scan_busy: 'A scan is still finishing',
  invalid_pid: 'Couldn’t scan listening ports',
  process_not_found: 'Couldn’t scan listening ports',
  internal: 'Couldn’t scan listening ports',
  ipc: 'PortSleuth’s backend did not answer',
};

const SCAN_NEXT: Record<AppErrorKind, string | null> = {
  not_implemented: null,
  scan_failed: RETRY,
  timeout: 'Windows may be busy. Wait a moment, then press Retry.',
  scan_busy: 'Wait a few seconds, then press Retry.',
  invalid_pid: RETRY,
  process_not_found: RETRY,
  internal: RETRY,
  ipc: 'Restart PortSleuth.',
};

function title(kind: AppErrorKind, context: ErrorContext): string {
  if (context === 'scan') return SCAN_TITLE[kind];
  if (kind === 'ipc') return SCAN_TITLE.ipc;
  if (kind === 'not_implemented') return SCAN_TITLE.not_implemented;
  if (context === 'terminate') {
    // A crash or a lost answer may come after the process ended: claim nothing either way.
    return kind === 'internal' ? 'Terminate result unknown' : 'Couldn’t terminate the process';
  }
  if (kind === 'process_not_found') return 'Process no longer running';
  if (kind === 'invalid_pid') return 'No details for this PID';
  return 'Couldn’t read process details';
}

function nextStep(kind: AppErrorKind, context: ErrorContext): string | null {
  if (context === 'scan') return SCAN_NEXT[kind];
  // The terminate toast already says whether the list was refreshed after the request.
  if (context === 'terminate') return null;
  if (kind === 'ipc') return SCAN_NEXT.ipc;
  if (kind === 'process_not_found') return 'Refresh to update the list.';
  if (kind === 'internal' || kind === 'scan_failed' || kind === 'timeout' || kind === 'scan_busy')
    return 'Refresh to read them again. If it keeps happening, restart PortSleuth.';
  return null;
}

/** Text ending in a full stop, so sentences can be joined. */
export function asSentence(text: string): string {
  const trimmed = text.trim();
  return /[.!?]$/.test(trimmed) ? trimmed : `${trimmed}.`;
}

export function describeError(error: AppError, context: ErrorContext): ErrorText {
  const message =
    error.message.trim() === ''
      ? 'PortSleuth could not tell what went wrong.'
      : asSentence(error.message);
  const detail = error.detail?.trim() ? error.detail.trim() : null;
  return {
    title: title(error.kind, context),
    message,
    nextStep: nextStep(error.kind, context),
    detail,
  };
}
