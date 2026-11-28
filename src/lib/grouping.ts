// Pure scan-shaping helpers (CLAUDE.md "Binding group"): no I/O, no React. The table shows one
// row per binding group; the summary strip shows the counts.
import type { ListeningSocket } from './types';

/** Process fields shared by every socket in a group (they come from the same PID). */
export type GroupProcess = Pick<
  ListeningSocket,
  | 'processName'
  | 'executablePath'
  | 'user'
  | 'parentPid'
  | 'startTime'
  | 'metadataStatus'
  | 'processIdentity'
>;

/** The sockets sharing (pid, port); a socket without a PID is a group of its own. */
export interface BindingGroup {
  /** Stable React key: `pid:<pid>|port:<port>`, or `port:<port>|addr:<address>` without a PID. */
  key: string;
  port: number;
  pid: number | null;
  /** Distinct local addresses, in scan order. */
  addresses: string[];
  /** Distinct sockets (exact duplicates collapsed), in scan order. */
  sockets: ListeningSocket[];
  process: GroupProcess;
}

/** Counts for the summary strip, all from the current scan. */
export interface ScanSummary {
  /** Every socket the OS reported, before grouping. */
  listeningSockets: number;
  uniquePorts: number;
  /** Distinct non-null PIDs. */
  uniqueProcesses: number;
  /** Distinct non-null PIDs whose metadata is not fully available (status bar warning). */
  limitedProcesses: number;
}

function groupKey(s: ListeningSocket): string {
  // Without a PID nothing proves two sockets share a process, so the address is part of the key.
  return s.pid === null ? `port:${s.port}|addr:${s.localAddress}` : `pid:${s.pid}|port:${s.port}`;
}

function processOf(s: ListeningSocket): GroupProcess {
  return {
    processName: s.processName,
    executablePath: s.executablePath,
    user: s.user,
    parentPid: s.parentPid,
    startTime: s.startTime,
    metadataStatus: s.metadataStatus,
    processIdentity: s.processIdentity,
  };
}

/**
 * One group per (pid, port), sorted by port, then PID (PID-less groups last). Ties keep scan
 * order (the sort is stable).
 */
export function groupBindings(sockets: readonly ListeningSocket[]): BindingGroup[] {
  const groups = new Map<string, BindingGroup>();
  for (const s of sockets) {
    const key = groupKey(s);
    const group = groups.get(key);
    if (!group) {
      groups.set(key, {
        key,
        port: s.port,
        pid: s.pid,
        addresses: [s.localAddress],
        sockets: [s],
        process: processOf(s),
      });
    } else if (!group.addresses.includes(s.localAddress)) {
      group.addresses.push(s.localAddress);
      group.sockets.push(s);
    }
  }
  return [...groups.values()].sort(
    (a, b) =>
      a.port - b.port || (a.pid ?? Number.MAX_SAFE_INTEGER) - (b.pid ?? Number.MAX_SAFE_INTEGER),
  );
}

/** Summary counts over the raw scan. */
export function summarize(sockets: readonly ListeningSocket[]): ScanSummary {
  const pids = new Set<number>();
  const limited = new Set<number>();
  for (const s of sockets) {
    if (s.pid === null) continue;
    pids.add(s.pid);
    if (s.metadataStatus !== 'available') limited.add(s.pid);
  }
  return {
    listeningSockets: sockets.length,
    uniquePorts: new Set(sockets.map((s) => s.port)).size,
    uniqueProcesses: pids.size,
    limitedProcesses: limited.size,
  };
}
