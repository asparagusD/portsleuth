// Stand-in for the port table until C4.2: the real column head (handoff grid) and a quiet note
// with the number of rows the scan produced. Replaced, not extended, in C4.
const COLUMNS =
  'grid grid-cols-[76px_minmax(170px,1.2fr)_minmax(180px,1.4fr)_72px_minmax(140px,1fr)_28px] gap-x-4 px-4';

export function TablePlaceholder({ rows }: { rows: number | null }) {
  return (
    <section aria-label="Listening ports" className="flex min-h-0 flex-1 flex-col">
      <div
        className={`${COLUMNS} h-[30px] shrink-0 items-center border-b border-line text-[11.5px] font-medium text-fg-3`}
      >
        <span>Port</span>
        <span>Address</span>
        <span>Process</span>
        <span className="text-right">PID</span>
        <span>User</span>
        <span />
      </div>
      <div className="flex flex-1 flex-col items-center justify-center gap-1 text-center">
        <p className="text-fg-2">The port table arrives in the next build step.</p>
        {rows !== null && (
          <p className="text-sm text-fg-3">
            <span className="num">{rows}</span> {rows === 1 ? 'row' : 'rows'} ready from this scan
          </p>
        )}
      </div>
    </section>
  );
}
