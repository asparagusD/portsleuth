// Summary strip (SHAPE.md §3.2): four counts from the current scan, mono values divided by
// 1 px lines, no cards. "—" until a scan has succeeded; never a guessed number. Marked up as a
// description list so each value is announced with its label.
import type { ScanSummary } from '../lib/grouping';

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-px border-r border-line pr-6 last:border-r-0 last:pr-0">
      <dt className="text-[11.5px] leading-4 font-medium text-fg-3">{label}</dt>
      <dd className="num text-xl leading-[22px] font-medium">{value}</dd>
    </div>
  );
}

function clock(iso: string): string {
  return new Date(iso).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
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
        <Stat label="Last refreshed" value={scannedAt ? clock(scannedAt) : '—'} />
      </dl>
    </section>
  );
}
