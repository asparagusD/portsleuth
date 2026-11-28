import { useEffect, useMemo, useRef, useState } from 'react';
import { AppShell } from './components/AppShell';
import { PortTable } from './components/PortTable';
import { StatusBar, type ScanStatus } from './components/StatusBar';
import { SummaryStrip } from './components/SummaryStrip';
import { Toolbar } from './components/Toolbar';
import { TopBar } from './components/TopBar';
import { ping } from './lib/api';
import { countLabel, filterCounts, filterGroups, type QuickFilter } from './lib/filter';
import { useScan } from './state/useScan';

// Interim body text until C4.5 designs the loading, empty and failure states.
function TableNote({
  phase,
  hasResult,
  noMatch,
}: {
  phase: string;
  hasResult: boolean;
  noMatch: boolean;
}) {
  const text = noMatch
    ? 'No ports match the search and filter.'
    : hasResult
      ? 'No listening TCP ports'
      : phase === 'error'
        ? 'The scan failed. See the status bar.'
        : 'Scanning…';
  return <p className="px-4 py-6 text-center text-fg-3">{text}</p>;
}

const PLATFORM_LABEL = { windows: 'Windows', linux: 'Linux' } as const;

// Window root: one ping at launch for the platform badge; scan state comes from useScan (C4.1),
// which scans at launch and keeps the last results when a later scan fails.
function App() {
  const { state, groups, summary } = useScan();
  const [platform, setPlatform] = useState<string | null>(null);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<QuickFilter>('all');
  const searchRef = useRef<HTMLInputElement>(null);

  // Ctrl+F focuses the search (and keeps WebView2's own find bar closed).
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    let active = true;
    ping().then(
      (reply) => active && setPlatform(PLATFORM_LABEL[reply.platform]),
      // No platform badge if the bridge fails; the scan reports the error in the status bar.
      () => {},
    );
    return () => {
      active = false;
    };
  }, []);

  const result = state.result;
  // Local filtering over the kept scan; typing or switching filters never rescans.
  const visible = useMemo(() => filterGroups(groups, query, filter), [groups, query, filter]);
  const counts = useMemo(() => filterCounts(groups, query), [groups, query]);
  // A selected row hidden by the filter is not shown as selected; it is again once visible.
  const shownSelection = visible.some((g) => g.key === selectedKey) ? selectedKey : null;
  // The status bar reports the latest attempt; kept results stay in the strip and table.
  const status: ScanStatus =
    state.phase === 'error' && state.error
      ? { kind: 'failed', message: state.error.message }
      : state.phase === 'success' && result
        ? { kind: 'done', sockets: result.sockets.length }
        : { kind: 'scanning' };

  return (
    <AppShell
      topBar={<TopBar platform={platform} />}
      main={
        <>
          <SummaryStrip summary={summary} scannedAt={result?.scannedAt ?? null} />
          <Toolbar
            query={query}
            filter={filter}
            counts={counts}
            label={summary ? countLabel(visible.length, groups.length, summary) : ''}
            onQueryChange={setQuery}
            onFilterChange={setFilter}
            onClear={() => {
              setQuery('');
              setFilter('all');
            }}
            searchRef={searchRef}
          />
          <PortTable
            groups={visible}
            selectedKey={shownSelection}
            onSelect={setSelectedKey}
            // C5 opens the details panel here; until then opening only selects.
            onOpen={setSelectedKey}
            empty={
              <TableNote
                phase={state.phase}
                hasResult={result !== null}
                noMatch={groups.length > 0}
              />
            }
          />
        </>
      }
      details={null}
      statusBar={
        <StatusBar
          status={status}
          limitedProcesses={summary?.limitedProcesses ?? 0}
          platform={platform}
        />
      }
    />
  );
}

export default App;
