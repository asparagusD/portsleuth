import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { scanFixture } from './lib/mock/fixtures';

const api = vi.hoisted(() => ({
  ping: vi.fn(),
  scanListeningPorts: vi.fn(),
  isMainWindowMinimized: vi.fn().mockResolvedValue(false),
  getProcessDetails: vi.fn(),
  terminateProcess: vi.fn(),
}));
vi.mock('./lib/api', () => api);

const PING = { ok: true, platform: 'windows', version: '0.1.0' };

// jsdom has no showModal/close; stand in with the open attribute only.
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
  this.setAttribute('open', '');
};
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
  this.removeAttribute('open');
};

/** The status bar's live region (other parts of the page have their own). */
const statusBar = () => within(screen.getByRole('contentinfo'));

function summaryValue(label: string): string | null {
  const strip = screen.getByRole('region', { name: 'Scan summary' });
  return within(strip).getByText(label).nextElementSibling?.textContent ?? null;
}

describe('App shell', () => {
  it('shows dashes and "Scanning…" until the first scan returns', () => {
    api.ping.mockReturnValue(new Promise(() => {}));
    api.scanListeningPorts.mockReturnValue(new Promise(() => {}));
    render(<App />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('PortSleuth');
    expect(summaryValue('Listening sockets')).toBe('—');
    expect(summaryValue('Last refreshed')).toBe('—');
    expect(statusBar().getByRole('status').textContent).toBe('Scanning…');
  });

  it('fills the summary, status bar and platform from the scan and ping', async () => {
    api.ping.mockResolvedValue(PING);
    api.scanListeningPorts.mockResolvedValue(scanFixture('default'));
    render(<App />);
    expect((await statusBar().findByRole('status')).textContent).toBe(
      'Scan complete · 7 sockets · 12 ms',
    );
    expect(summaryValue('Listening sockets')).toBe('7');
    expect(summaryValue('Unique ports')).toBe('6');
    expect(summaryValue('Processes')).toBe('5');
    // A description list: each value is announced with its label.
    expect(screen.getAllByRole('term').map((t) => t.textContent)).toEqual([
      'Listening sockets',
      'Unique ports',
      'Processes',
      'Last refreshed',
    ]);
    expect(screen.getAllByRole('definition')).toHaveLength(4);
    // State 5: the backend's own warning, quiet, with the full text on hover.
    const note = screen.getByText(/^Some process details were unavailable for 2 processes/);
    expect(note.getAttribute('title')).toMatch(/does not ask for them\.$/);
    expect(note.className).not.toContain('text-warn');
    expect(screen.getAllByText('Windows')).toHaveLength(2); // badge and status bar
    // Scan on launch fills the table: one row per binding group.
    const grid = screen.getByRole('grid', { name: 'Listening ports' });
    expect(within(grid).getAllByRole('row')).toHaveLength(7); // header + 6 groups
  });

  it('reports a failed scan in the status bar and keeps the summary blank', async () => {
    api.ping.mockResolvedValue(PING);
    api.scanListeningPorts.mockRejectedValue({
      kind: 'scan_failed',
      message: 'Windows did not return the list of listening ports.',
      detail: 'GetExtendedTcpTable (IPv4) failed with Windows error 87.',
    });
    render(<App />);
    const alert = await screen.findByRole('alert');
    // The short title fits the bar; the full message is on hover; the OS code is in neither.
    expect(alert.textContent).toBe('Couldn’t scan listening ports');
    expect(alert.getAttribute('title')).toBe(
      'Couldn’t scan listening ports. Windows did not return the list of listening ports.',
    );
    expect(alert.className).toContain('text-error');
    expect(statusBar().queryByRole('status')).toBeNull();
    expect(summaryValue('Processes')).toBe('—');
    expect(screen.queryByText(/partial metadata/)).toBeNull();
  });

  it('reads quick filters with their counts; announces the count only for a search or filter (C7.2)', async () => {
    api.ping.mockResolvedValue(PING);
    const fixture = scanFixture('default');
    api.scanListeningPorts.mockResolvedValueOnce(fixture).mockResolvedValueOnce({
      ...fixture,
      sockets: fixture.sockets.filter((s) => s.port !== 8080),
    });
    render(<App />);
    await screen.findByText('Scan complete · 7 sockets · 12 ms');
    // Accessible names keep a separator between the label and its count.
    expect(screen.getByRole('button', { name: 'Common dev ports, 4' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'All, 6' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    // The visible count is plain text: a rescan that changes it is not read out.
    const count = screen.getByText('6 ports');
    expect(count.getAttribute('role')).toBeNull();
    const announcer = screen.getByTestId('result-announcer');
    expect(announcer.getAttribute('role')).toBe('status');
    expect(announcer.textContent).toBe('');
    fireEvent.click(screen.getByRole('button', { name: 'Common dev ports, 4' }));
    expect(count.textContent).toBe('4 of 6 ports');
    expect(announcer.textContent).toBe('Showing 4 of 6 ports');
    // A rescan (as auto-refresh does) changes the count but announces nothing new.
    await act(async () => {
      fireEvent.keyDown(window, { key: 'F5' });
    });
    await screen.findByText('Scan complete · 6 sockets · 12 ms');
    expect(count.textContent).toBe('3 of 5 ports');
    expect(announcer.textContent).toBe('Showing 4 of 6 ports');
    fireEvent.click(screen.getByRole('button', { name: 'All, 5' }));
    expect(announcer.textContent).toBe('Showing 5 ports');
  });

  it('names the Refresh button "Refresh" and exposes F5 as its shortcut', () => {
    api.ping.mockReturnValue(new Promise(() => {}));
    api.scanListeningPorts.mockReturnValue(new Promise(() => {}));
    render(<App />);
    const refresh = screen.getByRole('button', { name: 'Refresh' });
    expect(refresh.getAttribute('aria-keyshortcuts')).toBe('F5');
  });

  it('has no details panel while nothing is selected', () => {
    api.ping.mockReturnValue(new Promise(() => {}));
    api.scanListeningPorts.mockReturnValue(new Promise(() => {}));
    render(<App />);
    expect(screen.queryByRole('complementary', { name: 'Port details' })).toBeNull();
  });

  describe('details panel', () => {
    beforeEach(() => {
      api.ping.mockResolvedValue(PING);
      api.scanListeningPorts.mockReset().mockResolvedValue(scanFixture('default'));
      api.getProcessDetails.mockReset().mockReturnValue(new Promise(() => {}));
      api.terminateProcess.mockReset();
    });

    const panel = () => screen.queryByRole('complementary', { name: 'Port details' });
    const row = (label: string) => screen.getByRole('row', { name: label });

    it('announces the panel when Enter opens it, since focus stays on the row (C7.2)', async () => {
      render(<App />);
      await screen.findByText('Scan complete · 7 sockets · 12 ms');
      const announcer = screen.getByTestId('panel-announcer');
      expect(announcer.getAttribute('role')).toBe('status');
      expect(announcer.textContent).toBe('');
      const r = row('Port 3000, node.exe, PID 18452');
      r.focus();
      fireEvent.keyDown(r, { key: 'Enter' });
      expect(panel()).not.toBeNull();
      expect(announcer.textContent).toBe('Details for port 3000 open. Press Tab to read them.');
      fireEvent.keyDown(r, { key: 'ArrowDown' });
      expect(announcer.textContent).toBe('Details for port 5173 open. Press Tab to read them.');
      fireEvent.keyDown(window, { key: 'Escape' });
      expect(panel()).toBeNull();
      expect(announcer.textContent).toBe('');
    });

    it('opens on a row click, follows ↑ / ↓, and Esc closes it and refocuses the row', async () => {
      render(<App />);
      await screen.findByText('Scan complete · 7 sockets · 12 ms');
      fireEvent.click(row('Port 3000, node.exe, PID 18452'));
      expect(within(panel()!).getByText('3000')).toBeTruthy();
      expect(api.getProcessDetails).toHaveBeenLastCalledWith(18452);

      fireEvent.keyDown(row('Port 3000, node.exe, PID 18452'), { key: 'ArrowDown' });
      expect(within(panel()!).getByText('5173')).toBeTruthy();
      expect(api.getProcessDetails).toHaveBeenLastCalledWith(21036);

      fireEvent.keyDown(within(panel()!).getByRole('button', { name: 'Close details' }), {
        key: 'Escape',
      });
      expect(panel()).toBeNull();
      expect(document.activeElement).toBe(row('Port 5173, node.exe, PID 21036'));
    });

    it('Terminate… opens the confirmation; Esc there closes only the dialog', async () => {
      render(<App />);
      await screen.findByText('Scan complete · 7 sockets · 12 ms');
      fireEvent.click(row('Port 3000, node.exe, PID 18452'));
      fireEvent.click(within(panel()!).getByRole('button', { name: 'Terminate…' }));
      const dialog = screen.getByRole('alertdialog', { name: 'Terminate node.exe?' });
      expect(
        within(dialog).getByText('Ports held', { selector: 'dt' }).nextElementSibling?.textContent,
      ).toBe('3000');
      // The window-level Esc (close the panel) stays out of the dialog's way.
      fireEvent.keyDown(within(dialog).getByRole('button', { name: /^Cancel/ }), { key: 'Escape' });
      expect(panel()).not.toBeNull();
      fireEvent(dialog, new Event('cancel', { cancelable: true }));
      expect(screen.queryByRole('alertdialog')).toBeNull();
      expect(panel()).not.toBeNull();
    });

    const NODE_IDENTITY = scanFixture('default').sockets.find(
      (s) => s.pid === 18452,
    )!.processIdentity;
    /** The default scan without node.exe (PID 18452), as a rescan sees it after success. */
    const withoutNode = () => {
      const fixture = scanFixture('default');
      return { ...fixture, sockets: fixture.sockets.filter((s) => s.pid !== 18452) };
    };

    async function confirmTerminate() {
      render(<App />);
      await screen.findByText('Scan complete · 7 sockets · 12 ms');
      fireEvent.click(row('Port 3000, node.exe, PID 18452'));
      fireEvent.click(within(panel()!).getByRole('button', { name: 'Terminate…' }));
      fireEvent.click(screen.getByRole('button', { name: 'Terminate node.exe' }));
    }

    const toasts = () => screen.getByRole('region', { name: 'Notifications' });

    it.each([
      {
        outcome: 'access_denied',
        message:
          'Windows denied access to terminate node.exe (PID 18452). It belongs to another user or runs with higher privileges, and PortSleuth does not elevate itself. To end it, use a tool running as that user or as administrator.',
        title: 'Permission denied',
      },
      {
        outcome: 'already_exited',
        message: 'node.exe (PID 18452) is no longer running, so there was nothing to terminate.',
        title: 'node.exe already exited',
      },
      {
        outcome: 'identity_changed',
        message:
          'PID 18452 now belongs to a different process than the one you selected. Nothing was terminated.',
        title: 'Terminate cancelled',
      },
      {
        outcome: 'protected',
        message:
          'node.exe (PID 18452) is a protected Windows process. PortSleuth never terminates it.',
        title: 'Protected process',
      },
    ])(
      '$outcome: an alert toast with the reason, then a rescan',
      async ({ outcome, message, title }) => {
        api.terminateProcess.mockResolvedValue({ success: false, outcome, message });
        await confirmTerminate();
        const alert = await within(toasts()).findByRole('alert');
        expect(alert.textContent).toContain(title);
        expect(alert.textContent).toContain(message + ' The list has been refreshed.');
        expect(api.terminateProcess).toHaveBeenCalledOnce();
        expect(api.terminateProcess).toHaveBeenCalledWith(18452, NODE_IDENTITY);
        expect(api.scanListeningPorts).toHaveBeenCalledTimes(2);
        expect(screen.queryByRole('alertdialog')).toBeNull();
        // A failure keeps the panel open on the row.
        expect(panel()).not.toBeNull();
      },
    );

    it('failed: the Windows code stays behind a collapsed Details, never in the message', async () => {
      api.terminateProcess.mockResolvedValue({
        success: false,
        outcome: 'failed',
        message:
          'Windows could not terminate node.exe (PID 18452). Nothing else was tried. Refresh to see whether it is still running.',
        detail: 'TerminateProcess failed: The handle is invalid. (0x80070006)',
      });
      await confirmTerminate();
      const alert = await within(toasts()).findByRole('alert');
      expect(alert.textContent).toContain('PortSleuth did not end node.exe');
      const details = alert.querySelector('details');
      expect(details).not.toBeNull();
      expect(details!.open).toBe(false);
      expect(within(alert).getByText('Details').tagName).toBe('SUMMARY');
      expect(details!.textContent).toContain('(0x80070006)');
      // The visible body is the plain message.
      const body = within(alert).getByText(/^Windows could not terminate node\.exe/);
      expect(body.textContent).not.toContain('0x8007');
    });

    it('dismissing the last toast from the keyboard puts focus back on the row (C7.2)', async () => {
      api.terminateProcess.mockResolvedValue({
        success: false,
        outcome: 'protected',
        message: 'node.exe (PID 18452) is a protected Windows process.',
      });
      await confirmTerminate();
      const alert = await within(toasts()).findByRole('alert');
      const dismiss = within(alert).getByRole('button', { name: 'Dismiss' });
      dismiss.focus();
      fireEvent.click(dismiss);
      expect(within(toasts()).queryByRole('alert')).toBeNull();
      expect(document.activeElement).toBe(row('Port 3000, node.exe, PID 18452'));
    });

    it('an internal error while terminating: the result is unknown, and the toast says so', async () => {
      api.terminateProcess.mockRejectedValue({
        kind: 'internal',
        message:
          'PortSleuth hit an internal error while terminating the process, so it cannot tell whether the process ended.',
        detail: 'The terminate worker stopped unexpectedly: task 3 panicked',
      });
      await confirmTerminate();
      const alert = await within(toasts()).findByRole('alert');
      expect(alert.textContent).toContain('Terminate result unknown');
      expect(alert.textContent).toContain('cannot tell whether the process ended.');
      expect(alert.querySelector('details')?.textContent).toContain('task 3 panicked');
    });

    it('success: a status toast says the port is free and the list refreshed; the panel closes', async () => {
      api.terminateProcess.mockResolvedValue({
        success: true,
        outcome: 'terminated',
        message: 'Terminated node.exe (PID 18452).',
      });
      api.scanListeningPorts
        .mockReset()
        .mockResolvedValueOnce(scanFixture('default'))
        .mockResolvedValueOnce(withoutNode());
      await confirmTerminate();
      const status = await within(toasts()).findByRole('status');
      expect(status.textContent).toContain('node.exe terminated');
      expect(status.textContent).toContain(
        'PID 18452 has ended. Port 3000 is free. The list has been refreshed.',
      );
      expect(screen.queryByRole('alertdialog')).toBeNull();
      expect(panel()).toBeNull();
      expect(screen.queryByRole('row', { name: 'Port 3000, node.exe, PID 18452' })).toBeNull();
      // Focus lands on the table, not on the page (its row and the panel are gone).
      const grid = screen.getByRole('grid', { name: 'Listening ports' });
      expect(document.activeElement?.getAttribute('role')).toBe('row');
      expect(grid.contains(document.activeElement)).toBe(true);
    });

    it('success: focus lands on the table after a slow rescan removes the row (C6.5)', async () => {
      // As in the real window: the rescan answers after React has rendered the closed dialog.
      let rescanned!: (r: unknown) => void;
      api.terminateProcess.mockResolvedValue({
        success: true,
        outcome: 'terminated',
        message: 'Terminated node.exe (PID 18452).',
      });
      api.scanListeningPorts
        .mockReset()
        .mockResolvedValueOnce(scanFixture('default'))
        .mockReturnValueOnce(new Promise((resolve) => (rescanned = resolve)));
      await confirmTerminate();
      await act(async () => {});
      expect(screen.queryByRole('alertdialog')).toBeNull();
      await act(async () => rescanned(withoutNode()));
      expect(screen.queryByRole('row', { name: 'Port 3000, node.exe, PID 18452' })).toBeNull();
      const grid = screen.getByRole('grid', { name: 'Listening ports' });
      expect(document.activeElement?.getAttribute('role')).toBe('row');
      expect(grid.contains(document.activeElement)).toBe(true);
    });

    it('already exited: focus stays on Terminate… when the rescan makes it inert (C6.5)', async () => {
      let rescanned!: (r: unknown) => void;
      api.terminateProcess.mockResolvedValue({
        success: false,
        outcome: 'already_exited',
        message: 'node.exe (PID 18452) is no longer running.',
      });
      api.scanListeningPorts
        .mockReset()
        .mockResolvedValueOnce(scanFixture('default'))
        .mockReturnValueOnce(new Promise((resolve) => (rescanned = resolve)));
      render(<App />);
      await screen.findByText('Scan complete · 7 sockets · 12 ms');
      fireEvent.click(row('Port 3000, node.exe, PID 18452'));
      const terminate = within(panel()!).getByRole('button', { name: 'Terminate…' });
      // A real click focuses the button; jsdom's fireEvent.click does not.
      terminate.focus();
      fireEvent.click(terminate);
      fireEvent.click(screen.getByRole('button', { name: 'Terminate node.exe' }));
      await act(async () => {});
      expect(document.activeElement).toBe(terminate);
      await act(async () => rescanned(withoutNode()));
      // The port is gone, so the button is inert now, but it is the same element with focus.
      expect(terminate.isConnected).toBe(true);
      expect(terminate.getAttribute('aria-disabled')).toBe('true');
      expect(document.activeElement).toBe(terminate);
    });

    it('success without a confirmed free port or refresh says only what is known', async () => {
      api.terminateProcess.mockResolvedValue({
        success: true,
        outcome: 'terminated',
        message: 'Terminated node.exe (PID 18452).',
      });
      api.scanListeningPorts
        .mockReset()
        .mockResolvedValueOnce(scanFixture('default'))
        .mockRejectedValueOnce({ kind: 'scan_failed', message: 'boom' });
      await confirmTerminate();
      const status = await within(toasts()).findByRole('status');
      expect(status.textContent).toContain('PID 18452 has ended. The list could not be refreshed.');
      expect(status.textContent).not.toContain('is free');
    });

    it('in flight: progress shown and the dialog cannot be dismissed until the answer', async () => {
      let answer!: (r: unknown) => void;
      api.terminateProcess.mockReturnValue(new Promise((resolve) => (answer = resolve)));
      await confirmTerminate();
      const dialog = screen.getByRole('alertdialog');
      expect(within(dialog).getByRole('button', { name: 'Terminating node.exe…' })).toHaveProperty(
        'disabled',
        true,
      );
      fireEvent(dialog, new Event('cancel', { cancelable: true }));
      fireEvent.keyDown(dialog, { key: 'Escape' });
      expect(screen.getByRole('alertdialog')).toBe(dialog);
      expect(panel()).not.toBeNull();
      await act(async () =>
        answer({
          success: false,
          outcome: 'already_exited',
          message: 'node.exe (PID 18452) is no longer running.',
        }),
      );
      expect(screen.queryByRole('alertdialog')).toBeNull();
      expect(api.terminateProcess).toHaveBeenCalledOnce();
    });

    it('a bridge failure is reported as not ended, and the list still refreshes', async () => {
      // A bridge failure never reached the command, so the process was not ended.
      api.terminateProcess.mockRejectedValue({
        kind: 'ipc',
        message: 'PortSleuth’s window could not reach its backend.',
        detail: 'Command not allowed.',
      });
      await confirmTerminate();
      const alert = await within(toasts()).findByRole('alert');
      expect(alert.textContent).toContain('PortSleuth did not end node.exe');
      expect(alert.textContent).toContain(
        'PortSleuth’s window could not reach its backend. The list has been refreshed.',
      );
      expect(alert.querySelector('details')?.textContent).toContain('Command not allowed.');
      expect(api.scanListeningPorts).toHaveBeenCalledTimes(2);
    });

    it('cancel never calls the backend', async () => {
      render(<App />);
      await screen.findByText('Scan complete · 7 sockets · 12 ms');
      fireEvent.click(row('Port 3000, node.exe, PID 18452'));
      fireEvent.click(within(panel()!).getByRole('button', { name: 'Terminate…' }));
      fireEvent.click(screen.getByRole('button', { name: /^Cancel/ }));
      expect(api.terminateProcess).not.toHaveBeenCalled();
      expect(api.scanListeningPorts).toHaveBeenCalledTimes(1);
    });

    it('F5 starts no scan while the dialog is open, and still never reloads', async () => {
      render(<App />);
      await screen.findByText('Scan complete · 7 sockets · 12 ms');
      fireEvent.click(row('Port 3000, node.exe, PID 18452'));
      fireEvent.click(within(panel()!).getByRole('button', { name: 'Terminate…' }));
      expect(fireEvent.keyDown(window, { key: 'F5' })).toBe(false);
      expect(api.scanListeningPorts).toHaveBeenCalledTimes(1);
    });

    it('Esc in a filled search clears the search first and leaves the panel open', async () => {
      render(<App />);
      await screen.findByText('Scan complete · 7 sockets · 12 ms');
      fireEvent.keyDown(row('Port 8080, java.exe, PID 14388'), { key: 'Enter' });
      const search = screen.getByRole('searchbox', { name: 'Search ports' });
      fireEvent.change(search, { target: { value: 'java' } });
      fireEvent.keyDown(search, { key: 'Escape' });
      expect((search as HTMLInputElement).value).toBe('');
      expect(panel()).not.toBeNull();
      fireEvent.keyDown(search, { key: 'Escape' });
      expect(panel()).toBeNull();
    });

    it('an exited process: Refresh rescans, and the row gone from the scan keeps the panel', async () => {
      const fixture = scanFixture('default');
      const without8080 = { ...fixture, sockets: fixture.sockets.filter((s) => s.port !== 8080) };
      api.scanListeningPorts.mockResolvedValueOnce(fixture).mockResolvedValueOnce(without8080);
      api.getProcessDetails.mockRejectedValue({
        kind: 'process_not_found',
        message: 'No process with PID 14388 is running. It may have exited since the last scan.',
      });
      render(<App />);
      await screen.findByText('Scan complete · 7 sockets · 12 ms');
      fireEvent.click(row('Port 8080, java.exe, PID 14388'));
      const notice = await within(panel()!).findByRole('region', {
        name: 'Process not running',
      });
      fireEvent.click(within(notice).getByRole('button', { name: 'Refresh' }));
      await screen.findByText('Scan complete · 6 sockets · 12 ms');
      expect(api.scanListeningPorts).toHaveBeenCalledTimes(2);
      expect(screen.queryByRole('row', { name: 'Port 8080, java.exe, PID 14388' })).toBeNull();
      expect(
        within(panel()!).getByRole('region', { name: 'Port no longer listening' }),
      ).toBeTruthy();
      expect(within(panel()!).getByText('8080')).toBeTruthy();
      // Esc still closes it, with no row left to refocus.
      fireEvent.keyDown(window, { key: 'Escape' });
      expect(panel()).toBeNull();
    });
  });

  describe('search and quick filters', () => {
    beforeEach(() => {
      api.ping.mockResolvedValue(PING);
      api.scanListeningPorts.mockReset().mockResolvedValue(scanFixture('default'));
    });

    async function ready() {
      render(<App />);
      await screen.findByText('Scan complete · 7 sockets · 12 ms');
      return screen.getByRole('searchbox', { name: 'Search ports' });
    }
    const rowLabels = () =>
      within(screen.getByRole('grid', { name: 'Listening ports' }))
        .getAllByRole('row')
        .slice(1)
        .map((r) => r.getAttribute('aria-label'));

    it('filters rows locally as you type and never rescans', async () => {
      const search = await ready();
      expect(screen.getByText('6 ports')).toBeTruthy();
      fireEvent.change(search, { target: { value: 'node' } });
      expect(rowLabels()).toEqual([
        'Port 3000, node.exe, PID 18452',
        'Port 5173, node.exe, PID 21036',
      ]);
      expect(screen.getByText('2 of 6 ports')).toBeTruthy();
      fireEvent.change(search, { target: { value: ':8080' } });
      fireEvent.click(screen.getByRole('button', { name: /Unknown process/ }));
      fireEvent.click(screen.getByRole('button', { name: /All/ }));
      expect(api.scanListeningPorts).toHaveBeenCalledTimes(1);
    });

    it('combines the search with a quick filter', async () => {
      const search = await ready();
      fireEvent.click(screen.getByRole('button', { name: /Unknown process/ }));
      expect(rowLabels()).toHaveLength(2);
      fireEvent.change(search, { target: { value: '0.0.0.0' } });
      expect(rowLabels()).toEqual(['Port 5432, Unknown process, PID 3120']);
    });

    it('shows a no-match note instead of rows', async () => {
      const search = await ready();
      fireEvent.change(search, { target: { value: 'nginx' } });
      expect(rowLabels()).toEqual([]);
      expect(screen.getByRole('heading', { name: 'No ports match “nginx”' })).toBeTruthy();
      expect(screen.getByText('0 of 6 ports')).toBeTruthy();
    });

    it('↓ in the search selects and focuses the first row without opening it', async () => {
      const search = await ready();
      fireEvent.change(search, { target: { value: 'node' } });
      fireEvent.keyDown(search, { key: 'ArrowDown' });
      const row = screen.getByRole('row', { name: 'Port 3000, node.exe, PID 18452' });
      expect(document.activeElement).toBe(row);
      expect(row.getAttribute('aria-selected')).toBe('true');
      expect(screen.getByTestId('panel-announcer').textContent).toBe('');
    });

    it('Enter in the search opens the only match; with several it only focuses the first', async () => {
      const search = await ready();
      fireEvent.change(search, { target: { value: 'node' } });
      fireEvent.keyDown(search, { key: 'Enter' });
      expect(document.activeElement?.getAttribute('aria-label')).toBe(
        'Port 3000, node.exe, PID 18452',
      );
      expect(screen.getByTestId('panel-announcer').textContent).toBe('');
      fireEvent.change(search, { target: { value: ':5173' } });
      fireEvent.keyDown(search, { key: 'Enter' });
      expect(screen.getByTestId('panel-announcer').textContent).toBe(
        'Details for port 5173 open. Press Tab to read them.',
      );
      expect(document.activeElement?.getAttribute('aria-label')).toBe(
        'Port 5173, node.exe, PID 21036',
      );
    });

    it('Ctrl+F focuses the search; Esc there clears search and filter', async () => {
      const search = await ready();
      fireEvent.click(screen.getByRole('button', { name: /Common dev ports/ }));
      fireEvent.keyDown(window, { key: 'f', ctrlKey: true });
      expect(document.activeElement).toBe(search);
      fireEvent.change(search, { target: { value: 'java' } });
      expect(rowLabels()).toHaveLength(1);
      fireEvent.keyDown(search, { key: 'Escape' });
      expect((search as HTMLInputElement).value).toBe('');
      expect(screen.getByRole('button', { name: /All/ }).getAttribute('aria-pressed')).toBe('true');
      expect(rowLabels()).toHaveLength(6);
    });
  });

  describe('refresh and auto-refresh', () => {
    const SCANNED = Date.parse(scanFixture('default').scannedAt);

    beforeEach(() => {
      api.ping.mockResolvedValue(PING);
      api.scanListeningPorts.mockReset().mockResolvedValue(scanFixture('default'));
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(SCANNED + 90_000);
    });
    afterEach(() => {
      vi.useRealTimers();
      Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
    });

    async function ready() {
      render(<App />);
      await screen.findByText('Scan complete · 7 sockets · 12 ms');
    }
    const refresh = () => screen.getByRole('button', { name: 'Refresh' });

    it('shows Last refreshed as a relative time with the exact time in a tooltip', async () => {
      await ready();
      const value = within(screen.getByRole('region', { name: 'Scan summary' })).getByText(
        '1 min ago',
      );
      expect(value.getAttribute('title')).toMatch(/^Last refreshed .*\d{2}:\d{2}:\d{2}/);
      expect(value.className).not.toContain('text-warn');
      // Words, not a count: interface type at regular weight, quieter than the counts (C8.2b).
      expect(value.className).toContain('font-sans');
      expect(value.className).toContain('font-normal');
      expect(value.className).toContain('text-fg-2');
    });

    it('marks Last refreshed in the warn colour after 5 minutes', async () => {
      vi.setSystemTime(SCANNED + 6 * 60_000);
      await ready();
      expect(screen.getByText('6 min ago').className).toContain('text-warn');
    });

    it('Refresh rescans, shows progress in the button and keeps the table visible', async () => {
      await ready();
      let finish!: (v: unknown) => void;
      api.scanListeningPorts.mockReturnValueOnce(new Promise((r) => (finish = r)));
      fireEvent.click(refresh());
      expect(api.scanListeningPorts).toHaveBeenCalledTimes(2);
      expect(refresh().getAttribute('aria-busy')).toBe('true');
      expect(refresh().getAttribute('aria-disabled')).toBe('true');
      expect(screen.getAllByRole('row')).toHaveLength(7); // header + 6 rows still shown
      fireEvent.click(refresh()); // ignored while scanning
      expect(api.scanListeningPorts).toHaveBeenCalledTimes(2);
      await act(async () => finish(scanFixture('default')));
      expect(refresh().getAttribute('aria-busy')).toBe('false');
    });

    it('F5 refreshes, blocks the webview reload, and is ignored during a scan', async () => {
      await ready();
      api.scanListeningPorts.mockReturnValueOnce(new Promise(() => {}));
      expect(fireEvent.keyDown(window, { key: 'F5' })).toBe(false); // default prevented
      expect(api.scanListeningPorts).toHaveBeenCalledTimes(2);
      expect(fireEvent.keyDown(window, { key: 'F5' })).toBe(false);
      expect(api.scanListeningPorts).toHaveBeenCalledTimes(2);
    });

    it('auto-refresh is off at launch; on shows "5 s"; hidden says paused', async () => {
      await ready();
      const toggle = screen.getByRole('switch', { name: 'Auto-refresh' });
      expect(toggle.getAttribute('aria-checked')).toBe('false');
      expect(screen.queryByText('5 s')).toBeNull();
      fireEvent.click(toggle);
      expect(toggle.getAttribute('aria-checked')).toBe('true');
      expect(screen.getByText('5 s')).toBeTruthy();
      expect(screen.queryByText('Auto-refresh paused')).toBeNull();
      act(() => {
        Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
        document.dispatchEvent(new Event('visibilitychange'));
      });
      expect(screen.getByText('Auto-refresh paused')).toBeTruthy();
    });

    it('with auto-refresh on, routine scans are not announced every 5 s (C7.2)', async () => {
      await ready();
      const live = () => within(screen.getByRole('contentinfo')).getByRole('status');
      expect(live().getAttribute('aria-live')).toBeNull(); // polite, from role="status"
      fireEvent.click(screen.getByRole('switch', { name: 'Auto-refresh' }));
      expect(live().getAttribute('aria-live')).toBe('off');
      fireEvent.click(screen.getByRole('switch', { name: 'Auto-refresh' }));
      expect(live().getAttribute('aria-live')).toBeNull();
    });
  });

  describe('SPEC §6 states', () => {
    beforeEach(() => {
      api.ping.mockResolvedValue(PING);
      api.scanListeningPorts.mockReset();
    });
    const grid = () => screen.getByRole('grid', { name: 'Listening ports' });
    const bodyRows = () => within(grid()).getAllByRole('row').slice(1);

    it('1 · loading: skeleton rows in the table layout, grid marked busy', () => {
      api.scanListeningPorts.mockReturnValue(new Promise(() => {}));
      render(<App />);
      expect(grid().getAttribute('aria-busy')).toBe('true');
      const skeleton = screen.getByTestId('skeleton-rows');
      expect(skeleton.getAttribute('aria-hidden')).toBe('true');
      expect(skeleton.children).toHaveLength(10);
      expect(bodyRows()).toHaveLength(0);
    });

    it('3 · no listening ports: says what PortSleuth shows and offers Refresh', async () => {
      api.scanListeningPorts.mockResolvedValue(scanFixture('empty'));
      render(<App />);
      expect(await screen.findByRole('heading', { name: 'No listening ports' })).toBeTruthy();
      expect(screen.getByText(/Nothing on this computer is listening on a TCP port/)).toBeTruthy();
      expect(summaryValue('Listening sockets')).toBe('0');
      expect(grid().getAttribute('aria-busy')).toBe('false');
      const [, emptyRefresh] = screen.getAllByRole('button', { name: 'Refresh' });
      fireEvent.click(emptyRefresh!);
      expect(api.scanListeningPorts).toHaveBeenCalledTimes(2);
    });

    it('4 · no matches: names the search, explains the scope, and clears it', async () => {
      api.scanListeningPorts.mockResolvedValue(scanFixture('default'));
      render(<App />);
      await screen.findByText('6 ports');
      const search = screen.getByRole('searchbox', { name: 'Search ports' });
      fireEvent.change(search, { target: { value: 'nginx' } });
      expect(screen.getByRole('heading', { name: 'No ports match “nginx”' })).toBeTruthy();
      expect(screen.getByText(/Search covers port, address, process name and PID/)).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: 'Clear search and filters' }));
      expect((search as HTMLInputElement).value).toBe('');
      expect(bodyRows()).toHaveLength(6);
      expect(api.scanListeningPorts).toHaveBeenCalledTimes(1);
    });

    it('4 · no matches from a quick filter alone says which filter', async () => {
      const allNamed = {
        ...scanFixture('default'),
        sockets: scanFixture('default').sockets.filter((s) => s.processName !== null),
      };
      api.scanListeningPorts.mockResolvedValue(allNamed);
      render(<App />);
      await screen.findByText('4 ports');
      fireEvent.click(screen.getByRole('button', { name: /Unknown process/ }));
      expect(screen.getByRole('heading', { name: 'No ports match this filter' })).toBeTruthy();
      expect(screen.getByText(/Every listening port in this scan has a process name/)).toBeTruthy();
    });

    it('6 · scan failure with no results: what happened, what to do, and Retry', async () => {
      api.scanListeningPorts
        .mockRejectedValueOnce({
          kind: 'timeout',
          message:
            'The scan did not finish within 5 seconds, so PortSleuth stopped waiting for it.',
        })
        .mockResolvedValueOnce(scanFixture('default'));
      render(<App />);
      expect(await screen.findByRole('heading', { name: 'The scan took too long' })).toBeTruthy();
      expect(
        screen.getByText(
          'The scan did not finish within 5 seconds, so PortSleuth stopped waiting for it.',
        ),
      ).toBeTruthy();
      expect(
        screen.getByText(/Windows may be busy\. Wait a moment, then press Retry\./),
      ).toBeTruthy();
      expect(screen.getByText(/Nothing on this computer was changed/)).toBeTruthy();
      // No raw detail, so no Details disclosure.
      expect(document.querySelector('details')).toBeNull();
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
      });
      expect(api.scanListeningPorts).toHaveBeenCalledTimes(2);
      expect(bodyRows()).toHaveLength(6);
      expect(screen.queryByRole('heading', { name: 'The scan took too long' })).toBeNull();
    });

    it('6 · a scan failure with an OS code keeps it behind a collapsed Details', async () => {
      api.scanListeningPorts.mockRejectedValue({
        kind: 'scan_failed',
        message: 'Windows did not return the list of listening ports.',
        detail: 'GetExtendedTcpTable (IPv6) failed with Windows error 1450.',
      });
      render(<App />);
      await screen.findByRole('heading', { name: 'Couldn’t scan listening ports' });
      expect(
        screen.getByText(/^Press Retry\. If it keeps failing, restart PortSleuth\./),
      ).toBeTruthy();
      const details = document.querySelector('details')!;
      expect(details.querySelector('summary')?.textContent).toBe('Details');
      expect(details.open).toBe(false);
      expect(details.textContent).toContain('Windows error 1450');
    });

    it('6 · scan failure with earlier results: banner with Retry, results kept', async () => {
      api.scanListeningPorts
        .mockResolvedValueOnce(scanFixture('default'))
        .mockRejectedValueOnce({
          kind: 'scan_busy',
          message: 'An earlier scan is still finishing.',
        })
        .mockResolvedValueOnce(scanFixture('default'));
      render(<App />);
      await screen.findByText('6 ports');
      await act(async () => {
        fireEvent.keyDown(window, { key: 'F5' });
      });
      const banner = screen.getByRole('region', { name: 'Scan failed' });
      expect(banner.textContent).toMatch(
        /^A scan is still finishing\. An earlier scan is still finishing\. Wait a few seconds, then press Retry\./,
      );
      expect(banner.textContent).toMatch(/Showing results from \d{2}:\d{2}:\d{2}/);
      expect(bodyRows()).toHaveLength(6);
      expect(summaryValue('Listening sockets')).toBe('7');
      await act(async () => {
        fireEvent.click(within(banner).getByRole('button', { name: 'Retry' }));
      });
      expect(api.scanListeningPorts).toHaveBeenCalledTimes(3);
      expect(screen.queryByRole('region', { name: 'Scan failed' })).toBeNull();
    });
  });
});
