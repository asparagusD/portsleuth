// Toolbar (SHAPE.md §3.3, handoff .ps-toolbar): search, quick filters with counts, and the row
// count. Everything here filters rows already in memory; it never starts a scan. The quick
// filters are conveniences only: they narrow the view and label nothing.
import { Search } from 'lucide-react';
import { useState, type KeyboardEvent, type Ref } from 'react';
import type { QuickFilter } from '../lib/filter';
import { cn } from '../lib/utils';
import { iconProps } from './ui/icon';
import { Input } from './ui/input';
import { Kbd } from './ui/kbd';

const FILTERS: { id: QuickFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'common', label: 'Common dev ports' },
  { id: 'unknown', label: 'Unknown process' },
];

export function Toolbar({
  query,
  filter,
  counts,
  label,
  onQueryChange,
  onFilterChange,
  onClear,
  onEnterResults,
  searchRef,
}: {
  query: string;
  filter: QuickFilter;
  /** Rows each filter would show; null before any scan has succeeded (no invented zeros). */
  counts: Record<QuickFilter, number> | null;
  /** "15 ports" or "4 of 15 ports"; empty before the first scan. */
  label: string;
  onQueryChange: (query: string) => void;
  onFilterChange: (filter: QuickFilter) => void;
  /** Esc in the search: clear the query and the quick filter. */
  onClear: () => void;
  /** ↓ or Enter in the search: move to the first row; `open` is true for Enter. */
  onEnterResults?: (open: boolean) => void;
  searchRef?: Ref<HTMLInputElement>;
}) {
  const filled = query !== '';
  // What the live region says: the row count right after the user changes the search or a
  // filter, never after a rescan (auto-refresh changed the count every 5 s on a real system,
  // found with UI Automation in C7.2). Adjusted during render, React's pattern for state that
  // follows props.
  const [spoken, setSpoken] = useState({ query, filter, text: '' });
  if (spoken.query !== query || spoken.filter !== filter) {
    setSpoken({ query, filter, text: label ? `Showing ${label}` : '' });
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    // SHAPE §2's primary path: Ctrl+F, type ":3000", ↓ or Enter, without tabbing through the
    // filters and sort headers (critique round 2).
    if ((e.key === 'ArrowDown' || e.key === 'Enter') && onEnterResults) {
      e.preventDefault();
      onEnterResults(e.key === 'Enter');
      return;
    }
    if (e.key !== 'Escape' || (!filled && filter === 'all')) return;
    // Handled here, so a later Esc handler (closing the details panel, C5) does not also run.
    e.preventDefault();
    e.stopPropagation();
    onClear();
  }

  return (
    <div className="@container shrink-0">
      <div className="flex items-center gap-3 px-4 py-2.5">
        <div className="relative flex min-w-[180px] flex-[0_1_320px] items-center">
          <Search {...iconProps} className="pointer-events-none absolute left-2.5 text-fg-3" />
          <Input
            ref={searchRef}
            type="search"
            aria-label="Search ports"
            aria-keyshortcuts="Control+F"
            placeholder="Search port, process, PID or address"
            spellCheck={false}
            autoComplete="off"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            onKeyDown={onKeyDown}
            // At 960 px with the panel open the placeholder ends "…" instead of a cut word under
            // the keycap; Chromium's placeholder inherits text-overflow from the input (critique
            // round 2, C8.4a).
            className="pr-[58px] pl-[30px] text-ellipsis [&::-webkit-search-cancel-button]:appearance-none"
          />
          <Kbd aria-hidden="true" className="pointer-events-none absolute right-1.5">
            {filled ? 'Esc' : 'Ctrl F'}
          </Kbd>
        </div>
        <div role="group" aria-label="Quick filters" className="flex items-center gap-1">
          {FILTERS.map(({ id, label: name }) => {
            const pressed = filter === id;
            return (
              <button
                key={id}
                type="button"
                aria-pressed={pressed}
                onClick={() => onFilterChange(id)}
                className={cn(
                  'inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-sm font-medium whitespace-nowrap text-fg-2 transition-colors hover:bg-hover hover:text-fg',
                  pressed && 'bg-accent-soft text-primary hover:bg-accent-soft hover:text-primary',
                )}
              >
                {name}
                {counts && (
                  <>
                    {/* Read as "Common dev ports, 4", not "Common dev ports4". */}
                    <span className="sr-only">, {counts[id]}</span>
                    <span aria-hidden="true" className="num text-[11px] font-normal text-fg-3">
                      {counts[id]}
                    </span>
                  </>
                )}
              </button>
            );
          })}
        </div>
        <span className="ml-auto text-sm whitespace-nowrap text-fg-3 @max-[701px]:hidden">
          {label}
        </span>
        <span role="status" data-testid="result-announcer" className="sr-only">
          {spoken.text}
        </span>
      </div>
    </div>
  );
}
