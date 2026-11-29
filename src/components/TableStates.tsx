// Table-area states (SPEC §6 states 1, 3, 4 and 6 without results; handoff .ps-skel and
// .ps-empty). Copy follows Impeccable's UX-writing rules: say what happened, never guess a
// cause the backend did not report, and offer the next step.
import { Radar, RotateCw, SearchX, TriangleAlert, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import type { ErrorText } from '../lib/errors';
import { COMMON_DEV_PORTS, type QuickFilter } from '../lib/filter';
import { cn } from '../lib/utils';
import { COLUMNS, USER_COLUMN } from './PortTable';
import { Button } from './ui/button';
import { ErrorDetails } from './ui/error-details';
import { iconProps } from './ui/icon';
import { Kbd } from './ui/kbd';

const SKELETON_ROWS = 10;
// Varying bar widths so the placeholder reads as rows of text, not a striped block.
const WIDE = ['w-[62%]', 'w-[44%]', 'w-[76%]'];

function Bar({ className }: { className: string }) {
  return <span className={cn('block h-2.5 animate-pulse rounded-sm bg-fg/11', className)} />;
}

/** State 1: ten rows at the real row height in the table's own columns. */
export function SkeletonRows() {
  return (
    <div
      data-testid="skeleton-rows"
      aria-hidden="true"
      className="min-h-0 flex-1 overflow-hidden [scrollbar-gutter:stable]"
    >
      {Array.from({ length: SKELETON_ROWS }, (_, i) => {
        const wide = WIDE[i % WIDE.length]!;
        return (
          <div key={i} className={cn(COLUMNS, 'h-9 border-b border-line/60')}>
            <Bar className="ml-auto w-9" />
            <Bar className={wide} />
            <Bar className={wide} />
            <Bar className="ml-auto w-9" />
            <span className={USER_COLUMN}>
              <Bar className={wide} />
            </span>
            <span />
          </div>
        );
      })}
    </div>
  );
}

function EmptyState({
  icon: Icon,
  tone = 'quiet',
  title,
  children,
  action,
}: {
  icon: LucideIcon;
  tone?: 'quiet' | 'error';
  title: string;
  children: ReactNode;
  action: ReactNode;
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-1.5 p-8 text-center">
      <Icon
        {...iconProps}
        size={28}
        className={cn('mb-1.5', tone === 'error' ? 'text-error' : 'text-fg-3')}
      />
      <h2 className="max-w-[400px] text-lg font-semibold text-balance">{title}</h2>
      <div className="flex max-w-[400px] min-w-0 flex-col gap-1 text-pretty break-words text-fg-2">
        {children}
      </div>
      <div className="mt-2.5 flex gap-2">{action}</div>
    </div>
  );
}

/**
 * A button that stays focusable but does nothing while a scan runs (same as Refresh). Also
 * used by the details panel's not-running notice.
 */
export function ScanButton({
  busy,
  onClick,
  variant,
  children,
}: {
  busy: boolean;
  onClick: () => void;
  variant?: 'primary';
  children: ReactNode;
}) {
  return (
    <Button
      variant={variant}
      aria-busy={busy}
      aria-disabled={busy}
      onClick={() => {
        if (!busy) onClick();
      }}
    >
      {children}
    </Button>
  );
}

/** State 3: the scan worked and nothing is listening. */
export function NoPortsState({ busy, onRefresh }: { busy: boolean; onRefresh: () => void }) {
  return (
    <EmptyState
      icon={Radar}
      title="No listening ports"
      action={
        <ScanButton busy={busy} onClick={onRefresh}>
          <RotateCw {...iconProps} className={cn(busy && 'animate-pulse text-primary')} />
          Refresh
          <Kbd aria-hidden="true">F5</Kbd>
        </ScanButton>
      }
    >
      <p>
        Nothing on this computer is listening on a TCP port right now. PortSleuth lists every port
        in the listening state and the program that owns it.
      </p>
      <p>Start a server and press F5, or turn on auto-refresh.</p>
    </EmptyState>
  );
}

const FILTER_NAME: Record<Exclude<QuickFilter, 'all'>, string> = {
  common: 'Common dev ports',
  unknown: 'Unknown process',
};

const COMMON_LIST = [...COMMON_DEV_PORTS].sort((a, b) => a - b).join(', ');

/** State 4: rows exist, but the search or quick filter hides all of them. */
export function NoMatchState({
  query,
  filter,
  onClear,
}: {
  query: string;
  filter: QuickFilter;
  onClear: () => void;
}) {
  const q = query.trim();
  let title: string;
  let body: ReactNode;
  if (q !== '') {
    title = `No ports match “${q}”`;
    body = (
      <>
        <p>
          Search covers port, address, process name and PID. Use user: or path: to search those, or
          :3000 for an exact port.
        </p>
        {filter !== 'all' && <p>The {FILTER_NAME[filter]} filter is also on.</p>}
      </>
    );
  } else {
    title = 'No ports match this filter';
    body =
      filter === 'unknown' ? (
        <p>Every listening port in this scan has a process name.</p>
      ) : (
        <p>None of the common development ports ({COMMON_LIST}) is listening in this scan.</p>
      );
  }
  return (
    <EmptyState
      icon={SearchX}
      title={title}
      action={
        <Button onClick={onClear}>
          Clear search and filters
          <Kbd aria-hidden="true">Esc</Kbd>
        </Button>
      }
    >
      {body}
    </EmptyState>
  );
}

/** State 6 with nothing to show: the first scan (or every scan so far) failed. */
export function ScanFailedState({
  error,
  busy,
  onRetry,
}: {
  error: ErrorText;
  busy: boolean;
  onRetry: () => void;
}) {
  return (
    <EmptyState
      icon={TriangleAlert}
      tone="error"
      title={error.title}
      action={
        <ScanButton variant="primary" busy={busy} onClick={onRetry}>
          Retry
        </ScanButton>
      }
    >
      <p>{error.message}</p>
      <p>{error.nextStep ? `${error.nextStep} ` : ''}Nothing on this computer was changed.</p>
      {error.detail && <ErrorDetails detail={error.detail} className="mt-1 self-center" />}
    </EmptyState>
  );
}

/** State 6 with earlier results: they stay on screen; this says why they may be old. */
export function ScanFailedBanner({
  error,
  since,
  busy,
  onRetry,
}: {
  error: ErrorText;
  /** Local time of the results still shown ("14:32:07"). */
  since: string;
  busy: boolean;
  onRetry: () => void;
}) {
  return (
    <section
      aria-label="Scan failed"
      className="mx-4 mb-2.5 flex shrink-0 items-start gap-2.5 rounded-md border border-error/45 bg-error/9 py-2 pr-2 pl-3 text-[12.5px]"
    >
      <TriangleAlert {...iconProps} className="mt-[5px] shrink-0 text-error" />
      <div className="flex min-w-0 flex-1 flex-col gap-1 py-[3px]">
        <p className="text-pretty break-words">
          <strong className="font-semibold">{error.title}.</strong> {error.message}
          {error.nextStep && ` ${error.nextStep}`} Showing results from{' '}
          <span className="num">{since}</span>; they may be out of date.
        </p>
        {error.detail && <ErrorDetails detail={error.detail} />}
      </div>
      <ScanButton busy={busy} onClick={onRetry}>
        Retry
      </ScanButton>
    </section>
  );
}
