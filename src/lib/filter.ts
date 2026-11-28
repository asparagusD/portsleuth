// Pure, local filtering for the ports table (SPEC §5.3, handoff Resolution 7). Runs on the
// groups already in memory; nothing here ever triggers a scan.
import type { BindingGroup, ScanSummary } from './grouping';

export type QuickFilter = 'all' | 'common' | 'unknown';

/**
 * SPEC §5.3's convenience list. Being on this list says nothing about what a process is: the
 * filter only narrows the view, and no row is ever labelled because of it.
 */
export const COMMON_DEV_PORTS: ReadonlySet<number> = new Set([
  3000, 3001, 4000, 5000, 5173, 8000, 8080, 5432, 3306, 6379,
]);

const DIGITS = /^\d+$/;

function includes(value: string | null, term: string): boolean {
  return value !== null && value.toLowerCase().includes(term);
}

/**
 * One group against one query.
 * - blank: matches;
 * - `:3000` (colon plus digits): the port, exactly;
 * - `user:x` / `path:x`: that field only (the path is not shown in the table, so a plain search
 *   never matches it silently);
 * - digits: port or PID contains them (not addresses, where "0" would match everything);
 * - anything else: process name or a local address contains it.
 * Case-insensitive throughout.
 */
export function matchesQuery(g: BindingGroup, rawQuery: string): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (q === '') return true;
  // ":" plus digits only, so IPv6 text such as "::1" still searches addresses.
  if (q.startsWith(':') && DIGITS.test(q.slice(1))) return g.port === Number(q.slice(1));
  if (q.startsWith('user:')) {
    const term = q.slice(5).trim();
    return term === '' || includes(g.process.user, term);
  }
  if (q.startsWith('path:')) {
    const term = q.slice(5).trim();
    return term === '' || includes(g.process.executablePath, term);
  }
  if (DIGITS.test(q))
    return String(g.port).includes(q) || (g.pid !== null && String(g.pid).includes(q));
  return includes(g.process.processName, q) || g.addresses.some((a) => includes(a, q));
}

function matchesFilter(g: BindingGroup, filter: QuickFilter): boolean {
  if (filter === 'common') return COMMON_DEV_PORTS.has(g.port);
  if (filter === 'unknown') return g.process.processName === null;
  return true;
}

/** Rows to show, in input order. */
export function filterGroups(
  groups: readonly BindingGroup[],
  query: string,
  filter: QuickFilter,
): BindingGroup[] {
  return groups.filter((g) => matchesQuery(g, query) && matchesFilter(g, filter));
}

/** Row count each quick filter would give under the current search. */
export function filterCounts(
  groups: readonly BindingGroup[],
  query: string,
): Record<QuickFilter, number> {
  const searched = groups.filter((g) => matchesQuery(g, query));
  return {
    all: searched.length,
    common: searched.filter((g) => matchesFilter(g, 'common')).length,
    unknown: searched.filter((g) => matchesFilter(g, 'unknown')).length,
  };
}

/**
 * Toolbar count ("15 ports", "4 of 15 ports"). It counts rows; it says "ports" only while every
 * row is a different port, and "rows" once a port is held by more than one process.
 */
export function countLabel(shown: number, total: number, summary: ScanSummary): string {
  const unit = total === summary.uniquePorts ? 'port' : 'row';
  const noun = total === 1 ? unit : `${unit}s`;
  return shown === total ? `${total} ${noun}` : `${shown} of ${total} ${noun}`;
}
