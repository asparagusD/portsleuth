import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { formatStarted } from '../lib/details';
import { groupBindings } from '../lib/grouping';
import { detailsFixture, scanFixture } from '../lib/mock/fixtures';
import type { ProcessDetails } from '../lib/types';
import { DetailsPanel } from './DetailsPanel';

const api = vi.hoisted(() => ({ getProcessDetails: vi.fn() }));
vi.mock('../lib/api', () => api);

const GROUPS = groupBindings(scanFixture('default').sockets);
const group = (port: number) => GROUPS.find((g) => g.port === port)!;
const details = (pid: number) => detailsFixture('default', pid)!;
const NOW = Date.parse('2026-11-29T12:00:00Z');

// The value cell that follows a label in the key-value list.
function field(label: string): HTMLElement {
  return screen.getByText(label, { selector: 'dt' }).nextElementSibling as HTMLElement;
}

/** The text an element's aria-describedby points at. */
function hintOf(el: HTMLElement): string | null {
  return document.getElementById(el.getAttribute('aria-describedby') ?? '')?.textContent ?? null;
}

function renderPanel(
  port: number,
  answer: Promise<ProcessDetails>,
  { gone = false, busy = false }: { gone?: boolean; busy?: boolean } = {},
) {
  api.getProcessDetails.mockReturnValue(answer);
  const onClose = vi.fn();
  const onRefresh = vi.fn();
  const onTerminate = vi.fn();
  render(
    <DetailsPanel
      group={group(port)}
      refreshKey="scan-1"
      gone={gone}
      busy={busy}
      onRefresh={onRefresh}
      onClose={onClose}
      onTerminate={onTerminate}
      now={NOW}
    />,
  );
  return { onClose, onRefresh, onTerminate };
}

const NOT_FOUND = {
  kind: 'process_not_found',
  message: 'No process with PID 14388 is running. It may have exited since the last scan.',
};

beforeEach(() => {
  api.getProcessDetails.mockReset();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('DetailsPanel', () => {
  it('its scrolling body is a named, focusable region, so the keyboard can scroll it (C7.2)', () => {
    renderPanel(445, new Promise(() => {}));
    const body = screen.getByRole('region', { name: 'Port and process information' });
    expect(body.tabIndex).toBe(0);
    expect(body.className).toContain('overflow-y-auto');
  });

  it('shows the port and bindings at once, and a loading state for the process', () => {
    renderPanel(3000, new Promise(() => {}));
    expect(screen.getByText('3000').className).toContain('num');
    const bindings = screen.getByRole('list', { name: 'Bindings' });
    expect(
      within(bindings)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual(['0.0.0.0All interfaces', '::All interfaces']);
    // C7.1: a long IPv6 address wraps in its chip; the scope label keeps at least 7.5rem.
    expect(bindings.className).toContain('grid-cols-[minmax(0,max-content)_minmax(7.5rem,1fr)]');
    expect(within(bindings).getByText('::').className).toContain('[overflow-wrap:anywhere]');
    expect(screen.getByRole('status').textContent).toBe('Loading process details…');
    expect(api.getProcessDetails).toHaveBeenCalledWith(18452);
  });

  it('full data: every field, a copyable mono path and no limitations', async () => {
    renderPanel(3000, Promise.resolve(details(18452)));
    expect(await screen.findByRole('heading', { name: 'node.exe' })).toBeTruthy();
    expect(field('PID').textContent).toBe('18452');
    expect(field('User').textContent).toBe('MOCKHOST\\dev');
    expect(field('Parent PID').textContent).toBe('9120');
    const started = formatStarted('2026-11-28T09:14:03Z', NOW)!;
    expect(field('Started').textContent).toBe(`${started.when} · ${started.age}`);
    expect(field('Metadata').textContent).toBe('Complete');
    const path = screen.getByText('C:\\Program Files\\nodejs\\node.exe');
    expect(path.className).toContain('num');
    expect(screen.queryByRole('list', { name: 'Limitations' })).toBeNull();
    expect(screen.queryByText(/Unavailable/)).toBeNull();
  });

  it('copies the path and confirms it for a moment', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    renderPanel(3000, Promise.resolve(details(18452)));
    const copy = await screen.findByRole('button', { name: 'Copy path' });
    await act(async () => {
      fireEvent.click(copy);
    });
    expect(writeText).toHaveBeenCalledWith('C:\\Program Files\\nodejs\\node.exe');
    expect(screen.getByRole('button', { name: 'Copied' })).toBeTruthy();
  });

  it('partial data: "Unavailable" with the reason, and every limitation listed by reason', async () => {
    renderPanel(5432, Promise.resolve(details(3120)));
    const limits = await screen.findByRole('list', { name: 'Limitations' });
    // Five missing fields, two reasons: each reason once, naming its fields.
    expect(
      within(limits)
        .getAllByRole('listitem')
        .map((l) => l.textContent),
    ).toEqual([
      'Process name and parent PID unavailable: Windows did not report it for this process.',
      expect.stringMatching(
        /^Executable path, user and start time unavailable: Windows denied access/,
      ),
    ]);
    expect(screen.getByRole('heading', { name: 'Unknown process' })).toBeTruthy();
    expect(field('User').textContent).toBe('Unavailable · access denied');
    expect(field('Parent PID').textContent).toBe('Unavailable');
    expect(field('Started').textContent).toBe('Unavailable · access denied');
    expect(field('Metadata').textContent).toBe('Partial · access denied');
    expect(screen.getByText('Unavailable · access denied', { selector: 'p' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Copy path' })).toHaveProperty('disabled', true);
  });

  it('the kernel has no executable file: "None · kernel process"', async () => {
    renderPanel(445, Promise.resolve(details(4)));
    expect(await screen.findByText('None · kernel process')).toBeTruthy();
    expect(screen.getByRole('list', { name: 'Limitations' }).textContent).toMatch(
      /PID 4 is the Windows kernel/,
    );
  });

  it('a socket without a PID is not looked up and says why', () => {
    renderPanel(9229, new Promise(() => {}));
    expect(api.getProcessDetails).not.toHaveBeenCalled();
    expect(field('PID').textContent).toBe('Unavailable');
    expect(screen.getByRole('list', { name: 'Limitations' }).textContent).toMatch(
      /did not report which process owns this socket/,
    );
  });

  it('not running: says so, keeps the scan data for context, and offers Refresh', async () => {
    const { onRefresh } = renderPanel(8080, Promise.reject(NOT_FOUND));
    const notice = await screen.findByRole('region', { name: 'Process not running' });
    expect(notice.textContent).toBe(
      'This process is no longer running. Windows has no process with PID 14388 now. ' +
        'Refresh to update the list.Refresh',
    );
    expect(screen.getByRole('heading', { name: 'java.exe' })).toBeTruthy();
    expect(screen.getByText('Not running')).toBeTruthy();
    expect(screen.queryByText('Listening')).toBeNull();
    fireEvent.click(within(notice).getByRole('button', { name: 'Refresh' }));
    expect(onRefresh).toHaveBeenCalledTimes(1);
  });

  it('not running: Refresh is inert while a scan already runs', async () => {
    const { onRefresh } = renderPanel(8080, Promise.reject(NOT_FOUND), { busy: true });
    const refresh = await screen.findByRole('button', { name: 'Refresh' });
    expect(refresh.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(refresh);
    expect(onRefresh).not.toHaveBeenCalled();
  });

  it('a reused PID: never shows the new process as the port owner', async () => {
    // Same PID as the scanned node.exe, but a later start time and another program.
    const other: ProcessDetails = {
      ...details(18452),
      processName: 'chrome.exe',
      executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      startTime: '2026-11-29T11:58:00Z',
    };
    const { onRefresh } = renderPanel(3000, Promise.resolve(other));
    const notice = await screen.findByRole('region', { name: 'PID reused' });
    expect(notice.textContent).toBe(
      'PID 18452 now belongs to a different process. The process from the scan has exited ' +
        'and Windows gave its PID to another program. Refresh to update the list.Refresh',
    );
    expect(screen.getByRole('heading', { name: 'node.exe' })).toBeTruthy();
    expect(screen.queryByText(/chrome/)).toBeNull();
    expect(screen.getByText('Not running')).toBeTruthy();
    fireEvent.click(within(notice).getByRole('button', { name: 'Refresh' }));
    expect(onRefresh).toHaveBeenCalledTimes(1);
  });

  it('a path that differs only in letter case is the same process', async () => {
    const sameProcess: ProcessDetails = {
      ...details(18452),
      executablePath: 'c:\\program files\\nodejs\\NODE.EXE',
    };
    renderPanel(3000, Promise.resolve(sameProcess));
    expect(await screen.findByText('c:\\program files\\nodejs\\NODE.EXE')).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'PID reused' })).toBeNull();
  });

  it('other lookup failures say what happened and what to do, without the not-running notice', async () => {
    renderPanel(
      8080,
      Promise.reject({
        kind: 'internal',
        message: 'PortSleuth hit an internal error while reading the process details.',
        detail: 'The details worker stopped unexpectedly: task 2 panicked',
      }),
    );
    const note = (await screen.findByText(/^Couldn’t read process details\./)).closest('p')!;
    expect(note.textContent).toBe(
      'Couldn’t read process details. PortSleuth hit an internal error while reading the ' +
        'process details. Refresh to read them again. If it keeps happening, restart ' +
        'PortSleuth. The values below are from the scan.',
    );
    const details = document.querySelector('details')!;
    expect(details.open).toBe(false);
    expect(details.textContent).toContain('task 2 panicked');
    expect(screen.queryByRole('region', { name: 'Process not running' })).toBeNull();
  });

  it('gone from the latest scan: says the port no longer listens, keeps the last data', async () => {
    renderPanel(3000, Promise.resolve(details(18452)), { gone: true });
    const notice = screen.getByRole('region', { name: 'Port no longer listening' });
    expect(notice.textContent).toBe(
      'This port is no longer listening. It was not in the latest scan; the details below ' +
        'are from when it was last seen.',
    );
    expect(within(notice).queryByRole('button')).toBeNull();
    expect(screen.getByText('Not listening')).toBeTruthy();
    expect(screen.queryByText('Listening')).toBeNull();
  });

  it('a SYSTEM service (as svchost read in C5.2): name and parent shown, the rest explained', async () => {
    const svchost: ProcessDetails = {
      pid: 1772,
      processName: 'svchost.exe',
      executablePath: null,
      user: null,
      parentPid: 1476,
      startTime: null,
      metadataStatus: 'permission_denied',
      processIdentity: null,
      limitations: [
        'Executable path unavailable: Windows denied access because the process runs under another account or with higher privileges than PortSleuth. PortSleuth does not request administrator rights.',
        'User unavailable: Windows denied access because the process runs under another account or with higher privileges than PortSleuth. PortSleuth does not request administrator rights.',
        'Start time unavailable: Windows denied access because the process runs under another account or with higher privileges than PortSleuth. PortSleuth does not request administrator rights.',
      ],
      termination: 'unverifiable',
    };
    renderPanel(5432, Promise.resolve(svchost));
    expect(await screen.findByRole('heading', { name: 'svchost.exe' })).toBeTruthy();
    expect(field('Parent PID').textContent).toBe('1476');
    expect(field('User').textContent).toBe('Unavailable · access denied');
    expect(field('Started').textContent).toBe('Unavailable · access denied');
    const limits = within(screen.getByRole('list', { name: 'Limitations' })).getAllByRole(
      'listitem',
    );
    // One entry for the shared reason, not the same sentence three times (critique round 2).
    expect(limits.map((l) => l.textContent?.split(':')[0])).toEqual([
      'Executable path, user and start time unavailable',
    ]);
  });

  it('Terminate… opens the confirmation for a process whose identity was read', () => {
    const { onTerminate } = renderPanel(3000, Promise.resolve(details(18452)));
    const terminate = screen.getByRole('button', { name: 'Terminate…' });
    expect(terminate.hasAttribute('aria-disabled')).toBe(false);
    expect(terminate.className).toContain('text-destructive');
    expect(hintOf(terminate)).toBe('Asks for confirmation first.');
    fireEvent.click(terminate);
    expect(onTerminate).toHaveBeenCalledOnce();
  });

  it.each([
    ['portsleuth_process', 'PortSleuth started this process, so it never ends it.'],
    ['protected', 'Protected Windows process. PortSleuth never ends it.'],
    ['more_privileged', /^Runs with higher privileges than PortSleuth/],
    ['privilege_unknown', /^Can't confirm this process runs without higher privileges/],
    ['unverifiable', "Can't verify this process's identity, so PortSleuth won't terminate it."],
  ] as const)(
    'the backend tier %s makes Terminate… inert with its own hint (critique round 2)',
    async (termination, hint) => {
      // A readable scan row (identity present) that the guard would still refuse, like
      // PortSleuth's own WebView2 child.
      const { onTerminate } = renderPanel(
        3000,
        Promise.resolve({ ...details(18452), termination }),
      );
      const terminate = screen.getByRole('button', { name: 'Terminate…' });
      await waitFor(() => expect(terminate.getAttribute('aria-disabled')).toBe('true'));
      expect(hintOf(terminate)).toMatch(hint);
      fireEvent.click(terminate);
      expect(onTerminate).not.toHaveBeenCalled();
    },
  );

  it('a caution tier keeps Terminate… and asks the dialog for the service warning', async () => {
    const { onTerminate } = renderPanel(
      3000,
      Promise.resolve({ ...details(18452), termination: 'caution' }),
    );
    await screen.findByText('Complete');
    const terminate = screen.getByRole('button', { name: 'Terminate…' });
    expect(terminate.hasAttribute('aria-disabled')).toBe(false);
    fireEvent.click(terminate);
    expect(onTerminate).toHaveBeenCalledWith(true);
  });

  it.each([
    [5432, "Windows won't let PortSleuth read this process, so PortSleuth won't terminate it."],
    [445, 'Protected Windows process. PortSleuth never ends it.'],
  ])('Terminate… is inert for port %i, with the reason shown beside it', (port, hint) => {
    const { onTerminate } = renderPanel(port, new Promise(() => {}));
    const terminate = screen.getByRole('button', { name: 'Terminate…' });
    expect(terminate.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(terminate);
    expect(onTerminate).not.toHaveBeenCalled();
    // Visible without hover or focus, and the button's description.
    expect(screen.getByText(hint)).toBeTruthy();
    expect(hintOf(terminate)).toBe(hint);
  });

  it('Terminate… is inert once the port is gone from the scan', () => {
    const { onTerminate } = renderPanel(3000, new Promise(() => {}), { gone: true });
    const terminate = screen.getByRole('button', { name: 'Terminate…' });
    fireEvent.click(terminate);
    expect(onTerminate).not.toHaveBeenCalled();
    expect(hintOf(terminate)).toBe(
      'This port is no longer listening. Refresh to see what holds it now.',
    );
  });

  it('long values wrap after their separators; labels use the label role (C8.2c)', async () => {
    renderPanel(
      3000,
      Promise.resolve({
        ...details(18452),
        processName: 'Ferrisbridge.ServiceHost.exe',
        user: 'MOCKHOST\\a.long.name',
      }),
    );
    const name = await screen.findByRole('heading', { name: 'Ferrisbridge.ServiceHost.exe' });
    expect(name.className).toContain('text-lg');
    expect(name.querySelectorAll('wbr')).toHaveLength(2);
    expect(field('User').textContent).toBe('MOCKHOST\\a.long.name');
    expect(field('User').querySelectorAll('wbr')).toHaveLength(3);
    expect(screen.getByText('User', { selector: 'dt' }).className).toContain('text-[11.5px]');
  });

  it('the close button calls onClose', () => {
    const { onClose } = renderPanel(3000, new Promise(() => {}));
    fireEvent.click(screen.getByRole('button', { name: 'Close details' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
