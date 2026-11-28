import { describe, expect, it } from 'vitest';
import { COMMON_DEV_PORTS, countLabel, filterCounts, filterGroups, matchesQuery } from './filter';
import { groupBindings, summarize } from './grouping';
import { scanFixture } from './mock/fixtures';

const SOCKETS = scanFixture('default').sockets;
const GROUPS = groupBindings(SOCKETS);
const ports = (q: string, f: Parameters<typeof filterGroups>[2] = 'all') =>
  filterGroups(GROUPS, q, f).map((g) => g.port);

describe('filterGroups: search', () => {
  it('shows every row for an empty or blank query', () => {
    expect(ports('')).toEqual([445, 3000, 5173, 5432, 8080, 9229]);
    expect(ports('   ')).toHaveLength(6);
  });

  it('matches a number against port or PID, not against addresses', () => {
    expect(ports('3000')).toEqual([3000]);
    expect(ports('51')).toEqual([5173]); // port 5173
    expect(ports('3120')).toEqual([5432]); // PID 3120
    expect(ports('4')).toEqual([445, 3000, 5432, 8080]); // ports 445, 5432; PIDs 4, 18452, 14388
    expect(ports('0')).not.toContain(9229); // "0" in 0.0.0.0 does not count
  });

  it('matches the port exactly with a leading colon', () => {
    expect(ports(':30')).toEqual([]);
    expect(ports(':3000')).toEqual([3000]);
    expect(ports(' :8080 ')).toEqual([8080]);
  });

  it('matches process names case-insensitively', () => {
    expect(ports('NODE')).toEqual([3000, 5173]);
    expect(ports('java.exe')).toEqual([8080]);
    expect(ports('system')).toEqual([445]);
  });

  it('matches local addresses, IPv4 and IPv6', () => {
    expect(ports('127.0.0')).toEqual([5173]);
    expect(ports('::1')).toEqual([9229]);
    expect(ports('0.0.0.0')).toEqual([445, 3000, 5432, 8080]);
  });

  it('does not search user or path without their prefix', () => {
    expect(ports('mockhost')).toEqual([]);
    expect(ports('nodejs')).toEqual([]);
    expect(ports('user:mockhost')).toEqual([3000, 5173, 8080]);
    expect(ports('USER:authority')).toEqual([445]);
    expect(ports('path:eclipse')).toEqual([8080]);
    expect(ports('path:')).toHaveLength(6); // prefix alone filters nothing yet
  });

  it('returns nothing when nothing matches', () => {
    expect(ports('nginx')).toEqual([]);
    expect(matchesQuery(GROUPS[0]!, 'nginx')).toBe(false);
  });
});

describe('filterGroups: quick filters', () => {
  it('lists the SPEC 5.3 convenience ports', () => {
    expect([...COMMON_DEV_PORTS].sort((a, b) => a - b)).toEqual([
      3000, 3001, 3306, 4000, 5000, 5173, 5432, 6379, 8000, 8080,
    ]);
  });

  it('Common dev ports keeps rows on those ports only', () => {
    expect(ports('', 'common')).toEqual([3000, 5173, 5432, 8080]);
  });

  it('Unknown process keeps rows without a process name', () => {
    expect(ports('', 'unknown')).toEqual([5432, 9229]);
  });

  it('combines search and a quick filter', () => {
    expect(ports('node', 'common')).toEqual([3000, 5173]);
    expect(ports('0.0.0.0', 'unknown')).toEqual([5432]);
    expect(ports('java', 'unknown')).toEqual([]);
  });

  it('counts each quick filter under the current search', () => {
    expect(filterCounts(GROUPS, '')).toEqual({ all: 6, common: 4, unknown: 2 });
    expect(filterCounts(GROUPS, 'node')).toEqual({ all: 2, common: 2, unknown: 0 });
  });
});

describe('countLabel', () => {
  const summary = summarize(SOCKETS);

  it('says "ports" when every row is a different port', () => {
    expect(countLabel(6, 6, summary)).toBe('6 ports');
    expect(countLabel(2, 6, summary)).toBe('2 of 6 ports');
    expect(countLabel(1, 6, summary)).toBe('1 of 6 ports');
  });

  it('says "rows" when a port is held by more than one process', () => {
    const shared = summarize([...SOCKETS, { ...SOCKETS[1]!, pid: 999 }]);
    expect(countLabel(7, 7, shared)).toBe('7 rows');
    expect(countLabel(1, 7, shared)).toBe('1 of 7 rows');
  });

  it('uses the singular for one row in total', () => {
    expect(countLabel(1, 1, { ...summary, uniquePorts: 1 })).toBe('1 port');
  });
});
