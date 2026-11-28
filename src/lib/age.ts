// How long ago the last successful scan was, for "Last refreshed" (handoff Resolution 1). Pure;
// the caller supplies elapsed milliseconds from its own clock.

/** After this, the age turns warn-coloured: a nudge to refresh, never an automatic one. */
export const STALE_AFTER_MS = 5 * 60 * 1000;

export function formatAge(elapsedMs: number): string {
  const s = Math.floor(Math.max(0, elapsedMs) / 1000);
  if (s < 5) return 'just now';
  if (s < 60) return `${s} s ago`;
  const min = Math.floor(s / 60);
  if (min < 60) return `${min} min ago`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} h ago`;
  return `${Math.floor(h / 24)} d ago`;
}

export function isStale(elapsedMs: number): boolean {
  return elapsedMs >= STALE_AFTER_MS;
}

/** Local wall-clock time, 24 h with seconds ("14:32:07"), for tooltips and the failure banner. */
export function formatClock(iso: string): string {
  return new Date(iso).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
}
