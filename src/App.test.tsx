import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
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
    expect((await screen.findByRole('status')).textContent).toBe('Scan complete · 7 sockets');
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
});
