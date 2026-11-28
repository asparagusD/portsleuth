// Pure table sorting for binding groups. The input is expected in groupBindings order (port,
// then PID); every column sort falls back to that order for ties, so rows never jump between
// refreshes that return the same data.
import type { BindingGroup } from './grouping';

export type SortColumn = 'port' | 'address' | 'process' | 'pid' | 'user';
export type SortDirection = 'ascending' | 'descending';
export interface SortState {
  column: SortColumn;
  direction: SortDirection;
}

export const DEFAULT_SORT: SortState = { column: 'port', direction: 'ascending' };

type Key = number | string | null;

function keyOf(g: BindingGroup, column: SortColumn): Key {
  switch (column) {
    case 'port':
      return g.port;
    case 'address':
      return g.addresses[0] ?? null;
    case 'process':
      return g.process.processName;
    case 'pid':
      return g.pid;
    case 'user':
      return g.process.user;
  }
}

const collator = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true });

function compareKeys(a: NonNullable<Key>, b: NonNullable<Key>, column: SortColumn): number {
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  // Addresses compare by code point so "0.0.0.0" < "127.0.0.1" < "::1" (a collator would put
  // the punctuation-led IPv6 forms first).
  if (column === 'address') return a < b ? -1 : a > b ? 1 : 0;
  return collator.compare(String(a), String(b));
}

/** Port, then PID (missing last): the default order and every tiebreak. */
function baseOrder(a: BindingGroup, b: BindingGroup): number {
  return a.port - b.port || (a.pid ?? Number.MAX_SAFE_INTEGER) - (b.pid ?? Number.MAX_SAFE_INTEGER);
}

/**
 * Sorted copy. Missing values (unknown name, PID or user) go last in both directions, because
 * "Unknown" is not a value to rank. Ties keep port, then PID, ascending.
 */
export function sortGroups(groups: readonly BindingGroup[], sort: SortState): BindingGroup[] {
  const sign = sort.direction === 'ascending' ? 1 : -1;
  return [...groups].sort((a, b) => {
    const ka = keyOf(a, sort.column);
    const kb = keyOf(b, sort.column);
    if (ka === null || kb === null) {
      if (ka !== kb) return ka === null ? 1 : -1;
      return baseOrder(a, b);
    }
    return sign * compareKeys(ka, kb, sort.column) || baseOrder(a, b);
  });
}

/** Header click: flip the active column, or start a new column ascending. */
export function nextSort(current: SortState, column: SortColumn): SortState {
  if (current.column !== column) return { column, direction: 'ascending' };
  return { column, direction: current.direction === 'ascending' ? 'descending' : 'ascending' };
}
