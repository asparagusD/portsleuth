import { describe, expect, it } from 'vitest';
import { groupBindings } from '../grouping';
import { scanFixture } from './fixtures';

const base = scanFixture('default');
const sockets = base.sockets;

describe('default scan fixture', () => {
  it('has dev servers on 3000, 5173 and 8080', () => {
    for (const port of [3000, 5173, 8080]) {
      expect(sockets.some((s) => s.port === port && s.metadataStatus === 'available')).toBe(true);
    }
  });

  it('has one PID listening on both 0.0.0.0 and :: for the same port', () => {
    const dual = sockets.filter((s) => s.port === 3000);
    expect(dual.map((s) => s.localAddress).sort()).toEqual(['0.0.0.0', '::']);
    expect(new Set(dual.map((s) => s.pid)).size).toBe(1);
  });

  it('has a 127.0.0.1-only binding', () => {
    const vite = sockets.filter((s) => s.port === 5173);
    expect(vite.map((s) => s.localAddress)).toEqual(['127.0.0.1']);
  });

  it('has a permission-denied row with a PID and no metadata', () => {
    const denied = sockets.filter((s) => s.metadataStatus === 'permission_denied');
    expect(denied).toHaveLength(1);
    expect(denied[0]).toMatchObject({
      processName: null,
      executablePath: null,
      user: null,
      parentPid: null,
      startTime: null,
    });
    expect(denied[0]?.pid).toEqual(expect.any(Number));
  });

  it('has a row with no PID, marked unknown', () => {
    const orphan = sockets.filter((s) => s.pid === null);
    expect(orphan).toHaveLength(1);
    expect(orphan[0]?.metadataStatus).toBe('unknown');
  });

  it('has PID 4 System on 445', () => {
    expect(sockets).toContainEqual(
      expect.objectContaining({ pid: 4, processName: 'System', port: 445 }),
    );
  });

  it('has a process identity exactly when pid, startTime and executablePath are all known', () => {
    for (const s of [...sockets, ...scanFixture('large').sockets]) {
      const complete = s.pid !== null && s.startTime !== null && s.executablePath !== null;
      expect(s.processIdentity).toEqual(
        complete ? { pid: s.pid, startTime: s.startTime, exePath: s.executablePath } : null,
      );
    }
    // System has no executable path, so it can never be verified for termination.
    expect(sockets.find((s) => s.pid === 4)?.processIdentity).toBeNull();
  });

  it('uses RFC 3339 UTC start times to the second', () => {
    for (const s of sockets) {
      if (s.startTime !== null) expect(s.startTime).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/);
    }
  });

  it('only uses LISTENING TCP sockets on the windows platform', () => {
    expect(base.platform).toBe('windows');
    for (const s of sockets) expect(s).toMatchObject({ protocol: 'TCP', state: 'LISTENING' });
  });
});

describe('other fixtures', () => {
  it('empty has no sockets', () => {
    expect(scanFixture('empty').sockets).toEqual([]);
  });

  it('large has 250 rows (500 dual-stack sockets) for the filter budget (C7.3)', () => {
    const large = scanFixture('large').sockets;
    expect(large).toHaveLength(500);
    expect(new Set(large.map((s) => `${s.port} ${s.localAddress}`)).size).toBe(500);
    expect(groupBindings(large)).toHaveLength(250);
  });

  it('edge has the extremes the harden pass checks', () => {
    const edge = scanFixture('edge').sockets;
    const ports = edge.map((s) => s.port);
    expect(Math.max(...ports)).toBe(65535);
    expect(Math.min(...ports)).toBe(1);
    // Seven addresses on one (port, PID): the row shows four chips and "+3".
    expect(edge.filter((s) => s.port === 65535)).toHaveLength(7);
    expect(edge.some((s) => (s.pid ?? 0) > 4_000_000_000)).toBe(true);
    expect(edge.some((s) => (s.executablePath?.length ?? 0) > 200)).toBe(true);
    expect(edge.some((s) => [...(s.processName ?? '')].some((c) => c.charCodeAt(0) > 127))).toBe(
      true,
    );
    expect(edge.some((s) => s.metadataStatus === 'permission_denied')).toBe(true);
  });
});
