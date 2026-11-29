// Status bar (SHAPE.md §3.5): scan status, the scan's own warnings, platform on the right.
// Status colours appear on the dot, and on the whole scan segment when a scan fails. Warnings
// (for example partial metadata on system processes) are quiet text: expected, not alarming
// (PRODUCT.md principle 4, decision D2).
import { cn } from '../lib/utils';

export type ScanStatus =
  | { kind: 'scanning' }
  | { kind: 'done'; sockets: number; durationMs: number }
  /** The error's short title, and its message for the hover text. */
  | { kind: 'failed'; title: string; message: string };

function statusText(s: ScanStatus): string {
  if (s.kind === 'scanning') return 'Scanning…';
  if (s.kind === 'failed') return s.title;
  return `Scan complete · ${s.sockets} ${s.sockets === 1 ? 'socket' : 'sockets'} · ${s.durationMs} ms`;
}

function hoverText(s: ScanStatus): string {
  return s.kind === 'failed' ? `${s.title}. ${s.message}` : statusText(s);
}

export function StatusBar({
  status,
  warnings,
  platform,
  autoRefresh = false,
  autoRefreshPaused = false,
}: {
  status: ScanStatus;
  /** ScanResult.warnings of the results on screen, word for word. */
  warnings: string[];
  platform: string | null;
  /** Auto-refresh is on: routine scans are not announced (failures still are). */
  autoRefresh?: boolean;
  /** Auto-refresh is on but waiting: window hidden or dialog open. */
  autoRefreshPaused?: boolean;
}) {
  return (
    // Inset divider and 16 px edge, as in the top bar (C8.2b).
    <footer className="flex h-7 shrink-0 items-center gap-4 bg-surface px-4 text-[11.5px] whitespace-nowrap text-fg-2 shadow-[inset_0_1px_0_var(--border)]">
      {/* A failure remounts as an alert so screen readers announce it at once; the whole
          segment turns error-coloured (handoff .ps-status--error) and keeps the full text in a
          title when it truncates. */}
      <span
        key={status.kind === 'failed' ? 'alert' : 'status'}
        role={status.kind === 'failed' ? 'alert' : 'status'}
        // With auto-refresh on, "Scanning…" and "Scan complete" would be read every 5 s.
        aria-live={status.kind !== 'failed' && autoRefresh ? 'off' : undefined}
        title={hoverText(status)}
        className={cn(
          'flex max-w-[60%] min-w-0 shrink-0 items-center gap-1.5',
          status.kind === 'failed' && 'text-error',
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            'size-1.5 shrink-0 rounded-full',
            status.kind === 'scanning' && 'animate-pulse bg-primary',
            status.kind === 'done' && 'bg-ok',
            status.kind === 'failed' && 'bg-error',
          )}
        />
        <span className="truncate">{statusText(status)}</span>
      </span>
      {warnings.length > 0 && (
        // One line: the first warning, cut to fit (it gives way before the scan status); every
        // warning in full on hover.
        <span className="min-w-0 shrink-[100] truncate text-fg-3" title={warnings.join('\n\n')}>
          {warnings[0]}
        </span>
      )}
      {autoRefreshPaused && <span>Auto-refresh paused</span>}
      <span className="flex-1" />
      {platform && <span>{platform}</span>}
    </footer>
  );
}
