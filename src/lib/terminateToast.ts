// The toast for each terminate result (SHAPE.md states 8 and 9, decision D2). Pure: the
// backend's own message is the body for every refusal; the toast adds only what the UI itself
// knows after its rescan (whether the list refreshed, which ports the rescan shows free).
import { asSentence, describeError } from './errors';
import type { AppError, OperationResult, ProcessIdentity, ScanResult } from './types';

/** What the terminate confirmation asks about, as the scan saw it. */
export interface TerminateTarget {
  name: string;
  pid: number;
  /** null when the path could not be read. */
  path: string | null;
  /** Every port this PID listens on in the current scan. */
  ports: number[];
  /** Captured at scan time; sent back to terminate_process unchanged. */
  identity: ProcessIdentity;
  /** The details' tier was "caution": the dialog adds the service-process warning. */
  caution?: boolean;
}

export type ToastTone = 'ok' | 'info' | 'warn' | 'denied';

/** A toast before the queue gives it an id. */
export interface ToastContent {
  tone: ToastTone;
  title: string;
  body: string;
  /** Raw Windows text or code, shown under a collapsed Details (C7.1). */
  detail?: string;
}

function listPorts(ports: number[]): string {
  if (ports.length === 1) return `Port ${ports[0]} is free.`;
  const head = ports.slice(0, -1).join(', ');
  return `Ports ${head} and ${ports[ports.length - 1]} are free.`;
}

function portList(ports: number[]): string {
  if (ports.length === 1) return `port ${ports[0]}`;
  return `ports ${ports.slice(0, -1).join(', ')} and ${ports[ports.length - 1]}`;
}

/** What the rescan shows for the PID, in place of the backend's "Refresh to …" advice. */
function rescanShows(pid: number, fresh: ScanResult): string {
  const ports = [...new Set(fresh.sockets.filter((s) => s.pid === pid).map((s) => s.port))];
  return ports.length === 0
    ? `The refreshed list no longer shows PID ${pid}.`
    : `The refreshed list still shows PID ${pid} listening on ${portList(ports.sort((a, b) => a - b))}.`;
}

/**
 * The backend's message for an outcome whose answer is in the rescan. Its closing advice to
 * refresh is already done, so after a rescan it is replaced by what that rescan saw (critique
 * round 2: "Refresh to check again. The list has been refreshed.").
 */
function withRescan(message: string, pid: number, fresh: ScanResult | null): string {
  if (!fresh) return `${asSentence(message)} The list could not be refreshed.`;
  const kept = asSentence(message).replace(/\s*Refresh to [^.]*\.$/, '');
  return `${kept} ${rescanShows(pid, fresh)}`;
}

/**
 * `fresh` is the rescan that followed the request, or null if it failed. A port counts as free
 * only when that rescan no longer lists it, so nothing is claimed that was not seen.
 */
export function terminateToast(
  target: TerminateTarget,
  result: OperationResult | AppError,
  fresh: ScanResult | null,
): ToastContent {
  const { name, pid } = target;
  const refreshed = fresh ? 'The list has been refreshed.' : 'The list could not be refreshed.';
  if (!('outcome' in result)) {
    const text = describeError(result, 'terminate');
    // A worker crash may come after the process ended, so that title claims nothing. A bridge
    // failure never reached the command, so the process was not ended.
    return {
      tone: 'denied',
      title: result.kind === 'internal' ? text.title : `PortSleuth did not end ${name}`,
      body: `${text.message} ${refreshed}`,
      ...(text.detail ? { detail: text.detail } : {}),
    };
  }
  const because = `${asSentence(result.message)} ${refreshed}`;
  switch (result.outcome) {
    case 'terminated': {
      const free = fresh
        ? target.ports.filter((port) => !fresh.sockets.some((s) => s.port === port))
        : [];
      const sentences = [
        `PID ${pid} has ended.`,
        free.length > 0 ? listPorts(free) : '',
        refreshed,
      ];
      return {
        tone: 'ok',
        title: `${name} terminated`,
        body: sentences.filter(Boolean).join(' '),
      };
    }
    case 'access_denied':
      return { tone: 'denied', title: 'Permission denied', body: because };
    case 'already_exited':
      return { tone: 'info', title: `${name} already exited`, body: because };
    case 'identity_changed':
      return { tone: 'warn', title: 'Terminate cancelled', body: because };
    case 'protected':
      return { tone: 'denied', title: 'Protected process', body: because };
    case 'still_exiting':
      return {
        tone: 'warn',
        title: `${name} is still exiting`,
        body: withRescan(result.message, pid, fresh),
      };
    case 'failed':
      return {
        tone: 'denied',
        title: `PortSleuth did not end ${name}`,
        body: withRescan(result.message, pid, fresh),
        ...(result.detail ? { detail: result.detail } : {}),
      };
  }
}
