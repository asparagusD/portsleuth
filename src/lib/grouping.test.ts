import { describe, expect, it } from 'vitest';
import { groupBindings, summarize } from './grouping';
import { scanFixture } from './mock/fixtures';
import type { ListeningSocket } from './types';

function socket(
  localAddress: string,
  port: number,
  pid: number | null,
  processName: string | null = null,
): ListeningSocket {
  return {
    protocol: 'TCP',
    localAddress,
    port,
    state: 'LISTENING',
    pid,
    processName,
    executablePath: null,
    user: null,
    parentPid: null,
    startTime: null,
    metadataStatus: pid === null ? 'unknown' : 'partial',
    processIdentity: null,
  };
}

describe('groupBindings', () => {
  it('puts an IPv4 and IPv6 pair from one process into one group with both addresses', () => {
    const groups = groupBindings([
      socket('0.0.0.0', 3000, 18452, 'node.exe'),
      socket('::', 3000, 18452, 'node.exe'),
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({ port: 3000, pid: 18452, addresses: ['0.0.0.0', '::'] });
    expect(groups[0]?.sockets).toHaveLength(2);
    expect(groups[0]?.process.processName).toBe('node.exe');
  });

  it('keeps two PIDs on the same port apart', () => {
    const groups = groupBindings([
      socket('127.0.0.1', 8080, 100, 'a.exe'),
      socket('::1', 8080, 200, 'b.exe'),
    ]);
    expect(groups.map((g) => [g.pid, g.addresses])).toEqual([
      [100, ['127.0.0.1']],
      [200, ['::1']],
    ]);
  });

  it('never merges rows without a PID, even on the same port', () => {
    const groups = groupBindings([socket('0.0.0.0', 9229, null), socket('::1', 9229, null)]);
    expect(groups).toHaveLength(2);
    expect(groups.map((g) => g.addresses)).toEqual([['0.0.0.0'], ['::1']]);
    expect(new Set(groups.map((g) => g.key)).size).toBe(2);
  });

  it('collapses exact duplicates (same pid, port and address)', () => {
    const dup = socket('0.0.0.0', 3000, 18452, 'node.exe');
    const groups = groupBindings([dup, { ...dup }, socket('::', 3000, 18452, 'node.exe')]);
    expect(groups).toHaveLength(1);
    expect(groups[0]?.addresses).toEqual(['0.0.0.0', '::']);
    expect(groups[0]?.sockets).toHaveLength(2);
  });

  it('collapses exact duplicates of PID-less rows too', () => {
    expect(groupBindings([socket('::1', 9229, null), socket('::1', 9229, null)])).toHaveLength(1);
  });

  it('sorts by port, then PID with PID-less rows last', () => {
    const groups = groupBindings([
      socket('0.0.0.0', 8080, 300),
      socket('0.0.0.0', 445, 4),
      socket('0.0.0.0', 8080, null),
      socket('0.0.0.0', 8080, 20),
    ]);
    expect(groups.map((g) => [g.port, g.pid])).toEqual([
      [445, 4],
      [8080, 20],
      [8080, 300],
      [8080, null],
    ]);
  });

  it('gives every group of the default fixture a unique key', () => {
    const groups = groupBindings(scanFixture('default').sockets);
    expect(groups).toHaveLength(6);
    expect(new Set(groups.map((g) => g.key)).size).toBe(groups.length);
  });

  it('returns no groups for an empty scan', () => {
    expect(groupBindings([])).toEqual([]);
  });
});

describe('summarize', () => {
  it('counts raw sockets, unique ports and distinct non-null PIDs', () => {
    const dup = socket('0.0.0.0', 3000, 18452);
    expect(
      summarize([dup, { ...dup }, socket('::', 3000, 18452), socket('::1', 9229, null)]),
    ).toEqual({ listeningSockets: 4, uniquePorts: 2, uniqueProcesses: 1, limitedProcesses: 1 });
  });

  it('counts the default fixture', () => {
    // 7 sockets; ports 3000 (x2), 5173, 8080, 5432, 9229, 445; the 9229 row has no PID.
    expect(summarize(scanFixture('default').sockets)).toEqual({
      listeningSockets: 7,
      uniquePorts: 6,
      uniqueProcesses: 5,
      // PID 3120 (permission_denied) and PID 4 (partial); the PID-less 9229 row is not a process.
      limitedProcesses: 2,
    });
  });

  it('counts the large and empty fixtures', () => {
    expect(summarize(scanFixture('large').sockets)).toEqual({
      listeningSockets: 500,
      uniquePorts: 250,
      uniqueProcesses: 250,
      limitedProcesses: 0,
    });
    expect(summarize([])).toEqual({
      listeningSockets: 0,
      uniquePorts: 0,
      uniqueProcesses: 0,
      limitedProcesses: 0,
    });
  });
});
