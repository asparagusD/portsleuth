import { describe, expect, it } from 'vitest';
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

  it('only uses LISTENING TCP sockets on the windows platform', () => {
    expect(base.platform).toBe('windows');
    for (const s of sockets) expect(s).toMatchObject({ protocol: 'TCP', state: 'LISTENING' });
  });
});

describe('other fixtures', () => {
  it('empty has no sockets', () => {
    expect(scanFixture('empty').sockets).toEqual([]);
  });

  it('large has 250 sockets with unique (port, address) pairs', () => {
    const large = scanFixture('large').sockets;
    expect(large).toHaveLength(250);
    expect(new Set(large.map((s) => `${s.port} ${s.localAddress}`)).size).toBe(250);
  });
});
