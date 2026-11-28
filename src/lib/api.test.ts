import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ping } from './api';

// Hoisted so the test never imports @tauri-apps/api/core (lint allows that only in api.ts).
const invoke = vi.hoisted(() => vi.fn());
vi.mock('@tauri-apps/api/core', () => ({ invoke }));

describe('ping', () => {
  beforeEach(() => {
    invoke.mockReset();
  });

  it('calls the ping command and returns its response', async () => {
    invoke.mockResolvedValue({ ok: true, platform: 'windows', version: '0.1.0' });
    await expect(ping()).resolves.toEqual({ ok: true, platform: 'windows', version: '0.1.0' });
    expect(invoke).toHaveBeenCalledWith('ping');
  });

  it('passes a backend AppError through unchanged', async () => {
    const backendError = {
      kind: 'not_implemented',
      message: 'Linux support is not implemented yet',
    };
    invoke.mockRejectedValue(backendError);
    await expect(ping()).rejects.toEqual(backendError);
  });

  it('wraps a bridge failure as an ipc AppError', async () => {
    invoke.mockRejectedValue('Command ping not found');
    await expect(ping()).rejects.toEqual({ kind: 'ipc', message: 'Command ping not found' });
  });
});
