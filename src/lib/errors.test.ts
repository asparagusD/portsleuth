import { describe, expect, it } from 'vitest';
import { describeError, type ErrorContext } from './errors';
import type { AppError, AppErrorKind } from './types';

const KINDS: AppErrorKind[] = [
  'not_implemented',
  'scan_failed',
  'timeout',
  'scan_busy',
  'invalid_pid',
  'process_not_found',
  'internal',
  'ipc',
];
const CONTEXTS: ErrorContext[] = ['scan', 'details', 'terminate'];

describe('describeError', () => {
  it.each(KINDS.flatMap((kind) => CONTEXTS.map((context) => ({ kind, context }))))(
    'gives $kind in $context a title and keeps the backend message',
    ({ kind, context }) => {
      const text = describeError({ kind, message: 'Something happened' }, context);
      expect(text.title).not.toBe('');
      expect(text.title).not.toMatch(/[.!]$/); // a heading, not a sentence
      expect(text.message).toBe('Something happened.');
    },
  );

  it('tells the user what to do after each scan error', () => {
    const next = (kind: AppErrorKind) =>
      describeError({ kind, message: 'x' }, 'scan').nextStep ?? '';
    expect(next('scan_failed')).toBe('Press Retry. If it keeps failing, restart PortSleuth.');
    expect(next('timeout')).toBe('Windows may be busy. Wait a moment, then press Retry.');
    expect(next('scan_busy')).toBe('Wait a few seconds, then press Retry.');
    expect(next('internal')).toBe('Press Retry. If it keeps failing, restart PortSleuth.');
    expect(next('ipc')).toBe('Restart PortSleuth.');
  });

  it('names each scan error so the heading differs by cause', () => {
    const title = (kind: AppErrorKind) => describeError({ kind, message: 'x' }, 'scan').title;
    expect(title('scan_failed')).toBe('Couldn’t scan listening ports');
    expect(title('timeout')).toBe('The scan took too long');
    expect(title('scan_busy')).toBe('A scan is still finishing');
    expect(title('ipc')).toBe('PortSleuth’s backend did not answer');
  });

  it('suggests a refresh for details, and nothing for a terminate (the toast says it)', () => {
    expect(describeError({ kind: 'internal', message: 'x' }, 'details')).toMatchObject({
      title: 'Couldn’t read process details',
      nextStep: 'Refresh to read them again. If it keeps happening, restart PortSleuth.',
    });
    expect(describeError({ kind: 'process_not_found', message: 'x' }, 'details').nextStep).toBe(
      'Refresh to update the list.',
    );
    for (const kind of KINDS) {
      expect(describeError({ kind, message: 'x' }, 'terminate').nextStep).toBeNull();
    }
    // A crashed terminate may or may not have ended the process.
    expect(describeError({ kind: 'internal', message: 'x' }, 'terminate').title).toBe(
      'Terminate result unknown',
    );
  });

  it('passes the raw OS detail through, and only when there is one', () => {
    const withDetail: AppError = {
      kind: 'scan_failed',
      message: 'Windows did not return the list of listening ports.',
      detail: 'GetExtendedTcpTable (IPv4) failed with Windows error 87.',
    };
    expect(describeError(withDetail, 'scan')).toEqual({
      title: 'Couldn’t scan listening ports',
      message: 'Windows did not return the list of listening ports.',
      nextStep: 'Press Retry. If it keeps failing, restart PortSleuth.',
      detail: 'GetExtendedTcpTable (IPv4) failed with Windows error 87.',
    });
    expect(describeError({ kind: 'timeout', message: 'x' }, 'scan').detail).toBeNull();
    expect(
      describeError({ kind: 'timeout', message: 'x', detail: '  ' }, 'scan').detail,
    ).toBeNull();
  });

  it('never leaves an empty message', () => {
    expect(describeError({ kind: 'ipc', message: '  ' }, 'scan').message).toBe(
      'PortSleuth could not tell what went wrong.',
    );
  });
});
