import { describe, expect, it } from 'vitest';
import { groupBindings } from './grouping';
import { scanFixture } from './mock/fixtures';
import type { ListeningSocket } from './types';
import { DEFAULT_SORT, nextSort, sortGroups } from './sortGroups';

const GROUPS = groupBindings(scanFixture('default').sockets);
const ports = (gs: { port: number }[]) => gs.map((g) => g.port);

function sock(port: number, pid: number | null, processName: string | null): ListeningSocket {
  return {
    protocol: 'TCP',
    localAddress: '127.0.0.1',
    port,
    state: 'LISTENING',
    pid,
    processName,
    executablePath: null,
    user: null,
    parentPid: null,
    startTime: null,
    metadataStatus: 'unknown',
    processIdentity: null,
  };
}

describe('sortGroups', () => {
  it('defaults to port ascending with PID as the tiebreaker', () => {
    expect(DEFAULT_SORT).toEqual({ column: 'port', direction: 'ascending' });
    const groups = groupBindings([sock(80, 9, 'b'), sock(80, 2, 'a'), sock(22, 5, 'c')]);
    expect(sortGroups(groups, DEFAULT_SORT).map((g) => g.pid)).toEqual([5, 2, 9]);
  });

  it('sorts port descending but keeps PID ascending within a port', () => {
    const groups = groupBindings([sock(80, 9, 'b'), sock(80, 2, 'a'), sock(22, 5, 'c')]);
    const sorted = sortGroups(groups, { column: 'port', direction: 'descending' });
    expect(sorted.map((g) => [g.port, g.pid])).toEqual([
      [80, 2],
      [80, 9],
      [22, 5],
    ]);
  });

  it('sorts by process name, case-insensitively, with unknown names last both ways', () => {
    const asc = sortGroups(GROUPS, { column: 'process', direction: 'ascending' });
    expect(asc.map((g) => g.process.processName)).toEqual([
      'java.exe',
      'node.exe',
      'node.exe',
      'System',
      null,
      null,
    ]);
    const desc = sortGroups(GROUPS, { column: 'process', direction: 'descending' });
    expect(desc.map((g) => g.process.processName)).toEqual([
      'System',
      'node.exe',
      'node.exe',
      'java.exe',
      null,
      null,
    ]);
  });

  it('breaks ties by port, then PID, whatever the direction', () => {
    const desc = sortGroups(GROUPS, { column: 'process', direction: 'descending' });
    // The two node.exe groups (3000, 5173) and the two unknown ones (5432, 9229) stay in port order.
    expect(ports(desc)).toEqual([445, 3000, 5173, 8080, 5432, 9229]);
  });

  it('sorts by PID with a missing PID last', () => {
    const asc = sortGroups(GROUPS, { column: 'pid', direction: 'ascending' });
    expect(asc.map((g) => g.pid)).toEqual([4, 3120, 14388, 18452, 21036, null]);
    const desc = sortGroups(GROUPS, { column: 'pid', direction: 'descending' });
    expect(desc.map((g) => g.pid)).toEqual([21036, 18452, 14388, 3120, 4, null]);
  });

  it('sorts by first address and by user, missing users last', () => {
    expect(ports(sortGroups(GROUPS, { column: 'address', direction: 'ascending' }))).toEqual([
      445, 3000, 5432, 8080, 5173, 9229,
    ]);
    const byUser = sortGroups(GROUPS, { column: 'user', direction: 'ascending' });
    expect(byUser.map((g) => g.process.user)).toEqual([
      'MOCKHOST\\dev',
      'MOCKHOST\\dev',
      'MOCKHOST\\dev',
      'NT AUTHORITY\\SYSTEM',
      null,
      null,
    ]);
  });

  it('returns a new array and leaves its input alone; same input gives same order', () => {
    const before = ports(GROUPS);
    const a = sortGroups(GROUPS, { column: 'process', direction: 'descending' });
    expect(a).not.toBe(GROUPS);
    expect(ports(GROUPS)).toEqual(before);
    expect(ports(sortGroups(GROUPS, { column: 'process', direction: 'descending' }))).toEqual(
      ports(a),
    );
  });
});

describe('nextSort', () => {
  it('flips the direction on the active column and starts ascending on a new one', () => {
    expect(nextSort(DEFAULT_SORT, 'port')).toEqual({ column: 'port', direction: 'descending' });
    expect(nextSort({ column: 'port', direction: 'descending' }, 'port')).toEqual(DEFAULT_SORT);
    expect(nextSort(DEFAULT_SORT, 'pid')).toEqual({ column: 'pid', direction: 'ascending' });
  });
});
