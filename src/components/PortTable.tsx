// Port table (SHAPE.md §3.4, handoff .ps-thead / .ps-row): one row per binding group. An ARIA
// grid with one tab stop: arrows, Home and End move the selection, Enter or a click opens the
// row. Headers sort; ties keep port, then PID, so rows do not jump between refreshes.
import { ArrowDown, ArrowUp, ChevronRight } from 'lucide-react';
import {
  type KeyboardEvent,
  type ReactNode,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { BindingGroup } from '../lib/grouping';
import { DEFAULT_SORT, nextSort, type SortColumn, sortGroups } from '../lib/sortGroups';
import { cn } from '../lib/utils';
import { Badge } from './ui/badge';
import { iconProps } from './ui/icon';

// Handoff grid; at ≤ 700 px of main width (the 960 window with the panel open) the User column
// hides and the columns tighten. Tailwind's @max-[N] means width < N, hence 701. Head, body
// and skeleton all reserve the scrollbar gutter, so columns line up with or without a scrollbar.
// C8.2a: Port is right-aligned like PID, so digits line up by place value, in a column only as
// wide as five digits and its sort arrow. Address, Process and User grow only to a cap and the
// chevron column takes the rest, so on a wide window a row still reads as one unit (critique
// round 2: at 1920 px the process started 647 px right of the port).
export const COLUMNS =
  'grid grid-cols-[56px_minmax(170px,280px)_minmax(180px,480px)_72px_minmax(140px,240px)_minmax(28px,1fr)] items-center gap-x-4 px-4 @max-[701px]:grid-cols-[52px_minmax(140px,1fr)_minmax(150px,1.2fr)_60px_20px] @max-[701px]:gap-x-3.5';
const HIDE_NARROW = '@max-[701px]:hidden';
// Critique #7 (approved): 8 px on top of the 16 px column gap, so right-aligned PIDs and
// left-aligned users no longer read as one value.
export const USER_COLUMN = `pl-2 ${HIDE_NARROW}`;
const MAX_CHIPS = 4;
// Chip gap (gap-1) and the room "+N" takes (its padding, up to "+99" in 11.5 px mono, a gap).
const GAP = 4;
const PLUS_WIDTH = 34;

/** Why a process name could not be shown (PRODUCT.md: say why, never guess). */
export function unknownReason(g: BindingGroup): string {
  if (g.pid === null)
    return 'Windows did not report which process owns this socket. The port is still listed.';
  if (g.process.metadataStatus === 'permission_denied')
    return 'Windows did not let PortSleuth read this process without administrator rights. The port is still listed.';
  if (g.process.metadataStatus === 'unknown')
    return 'PortSleuth could not read this process. It may have exited after the scan.';
  return 'Windows did not report a name for this process.';
}

const PARTIAL_TITLE =
  'Some details of this process could not be read, so some fields read "Unavailable".';

function rowLabel(g: BindingGroup): string {
  const name = g.process.processName ?? 'Unknown process';
  const pid = g.pid === null ? 'PID unavailable' : `PID ${g.pid}`;
  return `Port ${g.port}, ${name}, ${pid}`;
}

function Unavailable({ title }: { title: string }) {
  return (
    <span className="text-[11.5px] text-fg-3" title={title}>
      Unavailable
    </span>
  );
}

function Addresses({ addresses }: { addresses: string[] }) {
  const shown = addresses.slice(0, MAX_CHIPS);
  const box = useRef<HTMLSpanElement>(null);
  // How many whole chips fit. A chip that would be cut is hidden and counted in "+N" instead
  // (critique round 2: "192.168.0." with no sign that anything was hidden). Without layout
  // (tests), every chip counts as fitting.
  const [fit, setFit] = useState(shown.length);
  useLayoutEffect(() => {
    const cell = box.current?.parentElement;
    if (!cell || typeof ResizeObserver === 'undefined') return;
    const measure = () => {
      // Hidden chips are out of the flow but keep their width, so this needs no re-render.
      const widths = [...box.current!.children].map((c) => (c as HTMLElement).offsetWidth);
      let n = widths.length;
      const needs = (k: number) =>
        widths.slice(0, k).reduce((sum, w) => sum + w + GAP, 0) +
        (k < addresses.length ? PLUS_WIDTH : -GAP);
      while (n > 0 && needs(n) > cell.clientWidth) n -= 1;
      setFit(n);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(cell);
    return () => observer.disconnect();
  }, [addresses]);
  const rest = addresses.slice(fit);
  // "+N" is never clipped, and every address is on hover (C7.1: seven addresses at 960 px hid
  // the "+3" entirely).
  return (
    <span className="flex min-w-0 gap-1" title={addresses.join(', ')}>
      <span ref={box} className="relative flex min-w-0 gap-1 overflow-hidden">
        {shown.map((a, i) => (
          <span
            key={a}
            aria-hidden={i >= fit || undefined}
            className={cn(
              'num inline-flex h-5 shrink-0 items-center rounded-sm border border-line bg-inset px-1.5 text-[11.5px] text-fg-2',
              i >= fit && 'invisible absolute',
            )}
          >
            {a}
          </span>
        ))}
      </span>
      {rest.length > 0 && (
        <span
          title={rest.join(', ')}
          className="num inline-flex h-5 shrink-0 items-center px-1 text-[11.5px] text-fg-3"
        >
          +{rest.length}
        </span>
      )}
    </span>
  );
}

function ProcessCell({ g }: { g: BindingGroup }) {
  const name = g.process.processName;
  const partial = g.pid !== null && g.process.metadataStatus !== 'available';
  return (
    <span className="flex min-w-0 items-center gap-2">
      {name === null ? (
        <span className="truncate text-fg-2" title={unknownReason(g)}>
          Unknown process
        </span>
      ) : (
        <span className="truncate font-medium" title={name}>
          {name}
        </span>
      )}
      {/* Neutral, not warn: unelevated, most system processes are partial, and that must read
          as normal (PRODUCT.md principle 4). Real data showed amber on 8 of 15 rows, outshouting
          the user's own processes (critique round 2). The panel keeps the status colour. */}
      {partial && <Badge title={PARTIAL_TITLE}>Partial</Badge>}
    </span>
  );
}

const HEADERS: { column: SortColumn | null; label: string; className?: string }[] = [
  { column: 'port', label: 'Port', className: 'justify-end' },
  { column: 'address', label: 'Address' },
  { column: 'process', label: 'Process' },
  { column: 'pid', label: 'PID', className: 'justify-end' },
  { column: 'user', label: 'User', className: USER_COLUMN },
  { column: null, label: 'Details' },
];

export function PortTable({
  groups,
  selectedKey,
  onSelect,
  onOpen,
  empty = null,
  busy = false,
}: {
  /** Binding groups in groupBindings order. */
  groups: BindingGroup[];
  selectedKey: string | null;
  onSelect: (key: string) => void;
  /** Enter or click: opens the details panel. */
  onOpen: (key: string) => void;
  /** Shown below the column head when there are no rows: loading, empty, no-match or failure. */
  empty?: ReactNode;
  /** A first scan is running (aria-busy on the grid). */
  busy?: boolean;
}) {
  const [sort, setSort] = useState(DEFAULT_SORT);
  const rows = useMemo(() => sortGroups(groups, sort), [groups, sort]);
  const body = useRef<HTMLDivElement>(null);

  const selectedIndex = rows.findIndex((g) => g.key === selectedKey);
  // Roving tab stop: the selected row, or the first row when nothing visible is selected.
  const tabStop = selectedIndex === -1 ? 0 : selectedIndex;

  function moveTo(index: number) {
    const g = rows[index];
    if (!g) return;
    onSelect(g.key);
    body.current?.querySelector<HTMLElement>(`[data-row="${index}"]`)?.focus();
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>, index: number, key: string) {
    const last = rows.length - 1;
    const target = {
      ArrowDown: Math.min(index + 1, last),
      ArrowUp: Math.max(index - 1, 0),
      Home: 0,
      End: last,
    }[e.key];
    if (target !== undefined) {
      e.preventDefault();
      moveTo(target);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      onOpen(key);
    }
  }

  return (
    <section aria-label="Listening ports" className="@container flex min-h-0 flex-1 flex-col">
      <div
        role="grid"
        aria-label="Listening ports"
        aria-rowcount={rows.length + 1}
        aria-busy={busy}
        className={cn('flex min-h-0 flex-col', rows.length > 0 && 'flex-1')}
      >
        <div role="rowgroup" className="shrink-0 overflow-y-hidden [scrollbar-gutter:stable]">
          <div
            role="row"
            aria-rowindex={1}
            className={`${COLUMNS} h-[30px] border-b border-line text-[11.5px] font-medium text-fg-3`}
          >
            {HEADERS.map(({ column, label, className }) => {
              if (column === null)
                return (
                  <span key={label} role="columnheader" className="sr-only">
                    {label}
                  </span>
                );
              const active = sort.column === column;
              const Arrow = sort.direction === 'ascending' ? ArrowUp : ArrowDown;
              return (
                <span
                  key={label}
                  role="columnheader"
                  aria-sort={active ? sort.direction : undefined}
                  className={cn('flex min-w-0', className)}
                >
                  <button
                    type="button"
                    onClick={() => setSort(nextSort(sort, column))}
                    className={cn(
                      '-mx-1 flex h-6 items-center gap-1 rounded-sm px-1 transition-colors hover:text-fg',
                      active && 'text-fg-2',
                    )}
                  >
                    {label}
                    {active && <Arrow {...iconProps} size={12} />}
                  </button>
                </span>
              );
            })}
          </div>
        </div>
        {/* A rowgroup must hold rows: with none (empty, failed, no match) it is a plain box. */}
        <div
          ref={body}
          role={rows.length > 0 ? 'rowgroup' : undefined}
          className="min-h-0 flex-1 overflow-y-auto [scrollbar-gutter:stable]"
        >
          {rows.map((g, i) => {
            const selected = g.key === selectedKey;
            return (
              <div
                key={g.key}
                role="row"
                aria-rowindex={i + 2}
                aria-selected={selected}
                aria-label={rowLabel(g)}
                data-row={i}
                data-key={g.key}
                tabIndex={i === tabStop ? 0 : -1}
                onClick={() => {
                  onSelect(g.key);
                  onOpen(g.key);
                }}
                onKeyDown={(e) => onKeyDown(e, i, g.key)}
                className={cn(
                  COLUMNS,
                  'group h-9 cursor-default border-b border-line/60 transition-colors hover:bg-hover focus-visible:-outline-offset-2',
                  selected && 'bg-selected hover:bg-selected',
                )}
              >
                <span role="gridcell" className="num text-right text-md font-medium">
                  {g.port}
                </span>
                <span role="gridcell" className="min-w-0">
                  <Addresses addresses={g.addresses} />
                </span>
                <span role="gridcell" className="min-w-0">
                  <ProcessCell g={g} />
                </span>
                <span role="gridcell" className="text-right">
                  {g.pid === null ? (
                    <Unavailable title="Windows did not report an owning process ID." />
                  ) : (
                    <span className="num text-sm text-fg-2">{g.pid}</span>
                  )}
                </span>
                <span role="gridcell" className={cn('min-w-0 truncate', USER_COLUMN)}>
                  {g.process.user === null ? (
                    <Unavailable
                      title={
                        g.pid === null ? unknownReason(g) : 'The process owner could not be read.'
                      }
                    />
                  ) : (
                    <span className="text-[12.5px] text-fg-2" title={g.process.user}>
                      {g.process.user}
                    </span>
                  )}
                </span>
                <span
                  role="gridcell"
                  className={cn('flex justify-end text-fg-3', selected && 'text-primary')}
                >
                  <ChevronRight {...iconProps} />
                </span>
              </div>
            );
          })}
        </div>
      </div>
      {/* Outside the grid, so the grid holds only rows; fills the space the rows would. */}
      {rows.length === 0 && empty}
    </section>
  );
}
