// Status bar (SHAPE.md §3.5): scan status, a permission warning when some processes could not
// be fully read, platform on the right. Status colours appear on the dot and the icon, and on
// the whole scan segment when a scan fails.
import { TriangleAlert } from 'lucide-react';
import { cn } from '../lib/utils';
import { iconProps } from './ui/icon';

export type ScanStatus =
  | { kind: 'scanning' }
  | { kind: 'done'; sockets: number; durationMs: number }
  | { kind: 'failed'; message: string };

// Plain-language reason for the partial-metadata note (PRODUCT.md: normal, not alarming).
export const PARTIAL_HINT =
  'Windows did not let PortSleuth read some details of these processes, such as the user or ' +
  'the executable path. Their ports are still listed, and missing fields read "Unavailable".';

function statusText(s: ScanStatus): string {
  if (s.kind === 'scanning') return 'Scanning…';
  if (s.kind === 'failed') return `Scan failed · ${s.message}`;
  return `Scan complete · ${s.sockets} ${s.sockets === 1 ? 'socket' : 'sockets'} · ${s.durationMs} ms`;
}

export function StatusBar({
  status,
  limitedProcesses,
  platform,
  autoRefreshPaused = false,
}: {
  status: ScanStatus;
  limitedProcesses: number;
  platform: string | null;
  /** Auto-refresh is on but waiting: window hidden or dialog open. */
  autoRefreshPaused?: boolean;
}) {
  return (
    <footer className="flex h-7 shrink-0 items-center gap-4 border-t border-line bg-surface px-3 text-[11.5px] whitespace-nowrap text-fg-2">
      {/* A failure remounts as an alert so screen readers announce it at once; the whole
          segment turns error-coloured (handoff .ps-status--error) and keeps the full text in a
          title when it truncates. */}
      <span
        key={status.kind === 'failed' ? 'alert' : 'status'}
        role={status.kind === 'failed' ? 'alert' : 'status'}
        title={statusText(status)}
        className={cn(
          'flex min-w-0 items-center gap-1.5',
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
      {limitedProcesses > 0 && (
        <span className="flex items-center gap-1.5" title={PARTIAL_HINT}>
          <TriangleAlert {...iconProps} size={12} className="text-warn" />
          {limitedProcesses} {limitedProcesses === 1 ? 'process has' : 'processes have'} partial
          metadata
        </span>
      )}
      {autoRefreshPaused && <span>Auto-refresh paused</span>}
      <span className="flex-1" />
      {platform && <span>{platform}</span>}
    </footer>
  );
}
