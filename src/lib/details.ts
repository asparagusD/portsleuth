// Pure display helpers for the details panel (SPEC §5.4): no I/O, no React. They only reword
// values the backend read; nothing is inferred from the port number.
import { formatAge } from './age';

/** How far a binding reaches, from its local address alone. */
export function bindingScope(address: string): string {
  if (address === '0.0.0.0' || address === '::') return 'All interfaces';
  if (address.startsWith('127.') || address === '::1') return 'Loopback only';
  return 'This address only';
}

const pad = (n: number) => String(n).padStart(2, '0');

function startOfDay(ms: number): number {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/**
 * Local start time ("Today 09:14:03", "Yesterday …", else "2026-11-03 07:58:00") plus a relative
 * age. Null when the value cannot be read, so the caller shows "Unavailable", never a guess.
 */
export function formatStarted(iso: string, now: number): { when: string; age: string } | null {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return null;
  const d = new Date(t);
  const time = `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  const days = Math.round((startOfDay(now) - startOfDay(t)) / 86_400_000);
  const day =
    days === 0
      ? 'Today'
      : days === 1
        ? 'Yesterday'
        : `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  return { when: `${day} ${time}`, age: formatAge(now - t) };
}
