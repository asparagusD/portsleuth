import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { scanFixture } from './lib/mock/fixtures';

const api = vi.hoisted(() => ({ ping: vi.fn(), scanListeningPorts: vi.fn() }));
vi.mock('./lib/api', () => api);

const PING = { ok: true, platform: 'windows', version: '0.1.0' };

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
    expect(screen.getByRole('status').textContent).toBe('Scanning…');
  });

  it('fills the summary, status bar and platform from the scan and ping', async () => {
    api.ping.mockResolvedValue(PING);
    api.scanListeningPorts.mockResolvedValue(scanFixture('default'));
    render(<App />);
    expect((await screen.findByRole('status')).textContent).toBe(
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
    expect(screen.getByText(/2 processes have partial metadata/).getAttribute('title')).toMatch(
      /did not let PortSleuth read some details/,
    );
    expect(screen.getAllByText('Windows')).toHaveLength(2); // badge and status bar
    // Scan on launch fills the table: one row per binding group.
    const grid = screen.getByRole('grid', { name: 'Listening ports' });
    expect(within(grid).getAllByRole('row')).toHaveLength(7); // header + 6 groups
  });

  it('reports a failed scan in the status bar and keeps the summary blank', async () => {
    api.ping.mockResolvedValue(PING);
    api.scanListeningPorts.mockRejectedValue({ kind: 'scan_failed', message: 'boom' });
    render(<App />);
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe('Scan failed · boom');
    expect(alert.getAttribute('title')).toBe('Scan failed · boom');
    expect(alert.className).toContain('text-error');
    expect(screen.queryByRole('status')).toBeNull();
    expect(summaryValue('Processes')).toBe('—');
    expect(screen.queryByText(/partial metadata/)).toBeNull();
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
      expect(screen.getByText('No ports match the search and filter.')).toBeTruthy();
      expect(screen.getByText('0 of 6 ports')).toBeTruthy();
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
  });
});
