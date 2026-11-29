import { describe, expect, it } from 'vitest';
import { scanFixture } from './mock/fixtures';
import { terminateToast, type TerminateTarget } from './terminateToast';
import type { OperationResult, ScanResult } from './types';

const TARGET: TerminateTarget = {
  name: 'node.exe',
  pid: 18452,
  path: 'C:\\Program Files\\nodejs\\node.exe',
  ports: [3000],
  identity: {
    pid: 18452,
    startTime: '2026-11-28T14:14:03Z',
    exePath: 'C:\\Program Files\\nodejs\\node.exe',
  },
};

const STILL: OperationResult = {
  success: false,
  outcome: 'still_exiting',
  message:
    'Windows accepted the request to terminate node.exe (PID 18452), but it was still running after 2 seconds. Refresh to check again.',
};
const FAILED: OperationResult = {
  success: false,
  outcome: 'failed',
  message:
    'Windows could not terminate node.exe (PID 18452). Nothing else was tried. Refresh to see whether it is still running.',
};

const withPid: ScanResult = scanFixture('default');
const withoutPid: ScanResult = {
  ...withPid,
  sockets: withPid.sockets.filter((s) => s.pid !== 18452),
};

describe('terminateToast after a rescan (critique round 2)', () => {
  it.each([STILL, FAILED])(
    '$outcome: says what the rescan shows instead of asking for a refresh',
    (result) => {
      const body = terminateToast(TARGET, result, withPid).body;
      expect(body).not.toContain('Refresh to');
      expect(body).not.toContain('The list has been refreshed.');
      expect(body).toMatch(/The refreshed list still shows PID 18452 listening on port 3000\.$/);
    },
  );

  it('says the PID is gone when the rescan no longer lists it', () => {
    expect(terminateToast(TARGET, STILL, withoutPid).body).toBe(
      'Windows accepted the request to terminate node.exe (PID 18452), but it was still running after 2 seconds. The refreshed list no longer shows PID 18452.',
    );
  });

  it('keeps the advice to refresh when the rescan failed', () => {
    expect(terminateToast(TARGET, FAILED, null).body).toBe(
      `${FAILED.message} The list could not be refreshed.`,
    );
  });
});
