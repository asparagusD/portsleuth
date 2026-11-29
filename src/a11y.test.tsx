// axe-core against the whole app in each state a user meets (C7.2). jsdom cannot render colour,
// so color-contrast is off here; src/styles/contrast.test.ts checks every colour pair instead,
// and the browser-mock run with colour is recorded in the C7.2 commits.
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import axe from 'axe-core';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { scanFixture } from './lib/mock/fixtures';

const api = vi.hoisted(() => ({
  ping: vi.fn(),
  scanListeningPorts: vi.fn(),
  isMainWindowMinimized: vi.fn(),
  getProcessDetails: vi.fn(),
  terminateProcess: vi.fn(),
}));
vi.mock('./lib/api', () => api);

beforeAll(() => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
    this.removeAttribute('open');
  };
});

beforeEach(() => {
  vi.resetAllMocks();
  api.ping.mockResolvedValue({ ok: true, platform: 'windows', version: '0.1.0' });
  api.isMainWindowMinimized.mockResolvedValue(false);
  api.scanListeningPorts.mockResolvedValue(scanFixture('default'));
  api.getProcessDetails.mockReturnValue(new Promise(() => {}));
});

/** Violations, plus "incomplete" results for rules jsdom can still decide structurally. */
async function audit(): Promise<string[]> {
  const result = await axe.run(document.body, {
    rules: { 'color-contrast': { enabled: false } },
  });
  const structural = result.incomplete.filter((r) => r.id.startsWith('aria-'));
  return [...result.violations, ...structural].map(
    (r) => `${r.id}: ${r.nodes.map((n) => n.target.join(' ')).join(', ')}`,
  );
}

const scanned = () => screen.findByText('Scan complete · 7 sockets · 12 ms');

describe('axe (WCAG 2.2 A/AA and best practice, colour excluded)', () => {
  it('the scanned table', async () => {
    render(<App />);
    await scanned();
    expect(await audit()).toEqual([]);
  });

  it('the details panel and the terminate dialog', async () => {
    render(<App />);
    await scanned();
    fireEvent.click(screen.getByRole('row', { name: 'Port 3000, node.exe, PID 18452' }));
    const panel = screen.getByRole('complementary', { name: 'Port details' });
    expect(await audit()).toEqual([]);
    fireEvent.click(within(panel).getByRole('button', { name: 'Terminate…' }));
    expect(screen.getByRole('alertdialog')).toBeTruthy();
    expect(await audit()).toEqual([]);
  });

  it('a failed first scan with Details, and an empty scan', async () => {
    api.scanListeningPorts.mockRejectedValue({
      kind: 'scan_failed',
      message: 'Windows did not return the list of listening ports.',
      detail: 'GetExtendedTcpTable (IPv4) failed with Windows error 87.',
    });
    const { unmount } = render(<App />);
    await screen.findByRole('heading', { name: 'Couldn’t scan listening ports' });
    expect(await audit()).toEqual([]);
    unmount();
    api.scanListeningPorts.mockResolvedValue(scanFixture('empty'));
    render(<App />);
    await screen.findByRole('heading', { name: 'No listening ports' });
    expect(await audit()).toEqual([]);
  });

  it('a search that matches nothing', async () => {
    render(<App />);
    await scanned();
    await act(async () => {
      fireEvent.change(screen.getByRole('searchbox', { name: 'Search ports' }), {
        target: { value: 'nginx' },
      });
    });
    await screen.findByRole('heading', { name: 'No ports match “nginx”' });
    expect(await audit()).toEqual([]);
  });
});
