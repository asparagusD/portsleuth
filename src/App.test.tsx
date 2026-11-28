import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import App from './App';

const ping = vi.hoisted(() => vi.fn());
vi.mock('./lib/api', () => ({ ping }));

describe('App', () => {
  it('renders the PortSleuth heading', () => {
    ping.mockReturnValue(new Promise(() => {}));
    render(<App />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('PortSleuth');
  });

  it('shows the ping reply', async () => {
    ping.mockResolvedValue({ ok: true, platform: 'windows', version: '0.1.0' });
    render(<App />);
    expect((await screen.findByText(/Backend: ok/)).textContent).toBe(
      'Backend: ok · windows · v0.1.0',
    );
  });

  it('shows a backend error with its kind', async () => {
    ping.mockRejectedValue({
      kind: 'not_implemented',
      message: 'Linux support is not implemented yet',
    });
    render(<App />);
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Backend error (not_implemented): Linux support is not implemented yet',
    );
  });
});
