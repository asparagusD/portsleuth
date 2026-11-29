// Summary strip (SHAPE.md §3.2): four counts from the current scan, mono values divided by
// 1 px lines, no cards. "—" until a scan has succeeded; never a guessed number. Marked up as a
// description list so each value is announced with its label. Last refreshed reads as a live
// relative age ("2 min ago"), with the exact time in a tooltip; after 5 minutes it turns warn
// to nudge a refresh (Resolution 1), never to start one.
import { useEffect, useState } from 'react';
import { formatAge, formatClock, isStale } from '../lib/age';
import type { ScanSummary } from '../lib/grouping';
import { cn } from '../lib/utils';

function Stat({
  label,
  value,
  title,
  className,
}: {
  label: string;
  value: string;
  title?: string;
  className?: string;
}) {
  return (
    <div className="flex flex-col gap-px border-r border-line pr-6 last:border-r-0 last:pr-0">
      <dt className="text-[11.5px] leading-4 font-medium text-fg-3">{label}</dt>
      <dd className={cn('num text-xl leading-[22px] font-medium', className)} title={title}>
        {value}
      </dd>
    </div>
  );
}

// The age is words ("2 min ago"), not a count: interface type at regular weight in secondary
// text, so the three counts lead the strip (critique round 1 question 2, round 2: the heaviest
// value was the least important). Tabular figures keep it from jittering as it ticks.
const AGE = 'font-sans font-normal tabular-nums text-fg-2';

/**
 * A local clock that re-renders only its caller every `intervalMs`; no rescans. Also used by
 * the details panel for the start time's age.
 */
export function useNow(intervalMs: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  return now;
}

function LastRefreshed({ scannedAt }: { scannedAt: string }) {
  const now = useNow(1000);
  const elapsed = now - Date.parse(scannedAt);
  const date = new Date(scannedAt).toLocaleDateString([], { dateStyle: 'medium' });
  return (
    <Stat
      label="Last refreshed"
      value={formatAge(elapsed)}
      title={`Last refreshed ${date} at ${formatClock(scannedAt)}`}
      className={cn(AGE, isStale(elapsed) && 'text-warn')}
    />
  );
}

export function SummaryStrip({
  summary,
  scannedAt,
}: {
  summary: ScanSummary | null;
  scannedAt: string | null;
}) {
  const n = (v: number | undefined) => (v === undefined ? '—' : String(v));
  return (
    <section aria-label="Scan summary" className="shrink-0 border-b border-line px-4 py-2.5">
      <dl className="flex gap-6">
        <Stat label="Listening sockets" value={n(summary?.listeningSockets)} />
        <Stat label="Unique ports" value={n(summary?.uniquePorts)} />
        <Stat label="Processes" value={n(summary?.uniqueProcesses)} />
        {scannedAt ? (
          <LastRefreshed scannedAt={scannedAt} />
        ) : (
          <Stat label="Last refreshed" value="—" />
        )}
      </dl>
    </section>
  );
}
