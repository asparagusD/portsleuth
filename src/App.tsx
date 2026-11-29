import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { AppShell } from './components/AppShell';
import { DetailsPanel } from './components/DetailsPanel';
import { PortTable } from './components/PortTable';
import { StatusBar, type ScanStatus } from './components/StatusBar';
import { TerminateDialog, type TerminateTarget } from './components/TerminateDialog';
import { SummaryStrip } from './components/SummaryStrip';
import {
  NoMatchState,
  NoPortsState,
  ScanFailedBanner,
  ScanFailedState,
  SkeletonRows,
} from './components/TableStates';
import { Toolbar } from './components/Toolbar';
import { TopBar } from './components/TopBar';
import { formatClock } from './lib/age';
import { isMainWindowMinimized, ping } from './lib/api';
import { countLabel, filterCounts, filterGroups, type QuickFilter } from './lib/filter';
import type { BindingGroup } from './lib/grouping';
import { useAutoRefresh, useDocumentVisible } from './state/useAutoRefresh';
import { useScan } from './state/useScan';

const PLATFORM_LABEL = { windows: 'Windows', linux: 'Linux' } as const;

/** The confirmation's subject: the group's process and every port its PID holds right now. */
function terminateTarget(group: BindingGroup, groups: BindingGroup[]): TerminateTarget {
  const path = group.process.executablePath;
  const ports = [...new Set(groups.filter((g) => g.pid === group.pid).map((g) => g.port))];
  return {
    name: group.process.processName ?? path?.split('\\').pop() ?? `PID ${group.pid}`,
    pid: group.pid ?? 0,
    path,
    ports: (ports.length > 0 ? ports : [group.port]).sort((a, b) => a - b),
  };
}

/** Puts focus back on the selected row, e.g. after the details panel closes. */
function focusSelectedRow() {
  document.querySelector<HTMLElement>('[role="grid"] [role="row"][aria-selected="true"]')?.focus();
}

// Window root: one ping at launch for the platform badge; scan state comes from useScan (C4.1),
// which scans at launch and keeps the last results when a later scan fails.
function App() {
  const { state, isScanning, groups, summary, scan } = useScan();
  const [platform, setPlatform] = useState<string | null>(null);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  // The group shown in the details panel, as it was when opened; null while it is closed.
  // Kept so the panel can stay open, with a notice, if a refresh no longer finds it.
  const [opened, setOpened] = useState<BindingGroup | null>(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<QuickFilter>('all');
  const searchRef = useRef<HTMLInputElement>(null);
  // Off at every launch, never persisted (Resolution 1).
  const [autoRefresh, setAutoRefresh] = useState(false);
  const visibleWindow = useDocumentVisible();
  // The process the terminate confirmation asks about; null while it is closed.
  const [confirming, setConfirming] = useState<TerminateTarget | null>(null);
  const dialogOpen = confirming !== null;
  const autoRefreshPaused = autoRefresh && (!visibleWindow || dialogOpen);
  useAutoRefresh({
    enabled: autoRefresh,
    paused: !visibleWindow || dialogOpen,
    isScanning,
    scan: () => void scan(),
    // WebView2 keeps the page "visible" while minimised; the backend knows (C4.6a).
    skip: isMainWindowMinimized,
  });

  // Window shortcuts. Ctrl+F focuses the search (and keeps WebView2's find bar closed). F5
  // refreshes; its default (reloading the webview) is always blocked, and a press during a
  // scan is ignored by useScan.
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'F5' && !e.ctrlKey && !e.altKey && !e.metaKey) {
        e.preventDefault();
        void scan();
      } else if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [scan]);

  // Esc closes the panel and returns focus to its row. The search handles Esc first (and stops
  // it) while it has a query or filter to clear. While the terminate dialog is open, Esc is the
  // dialog's alone: preventing it here would also block the dialog's own cancel.
  useEffect(() => {
    if (opened === null || dialogOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      e.preventDefault();
      setOpened(null);
      focusSelectedRow();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [opened, dialogOpen]);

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
  const counts = useMemo(
    () => (result ? filterCounts(groups, query) : null),
    [result, groups, query],
  );
  // The opened group as the latest scan has it (also while a filter hides its row); null when
  // the scan no longer finds it, and the panel then shows it as gone.
  const liveOpen = opened && (groups.find((g) => g.key === opened.key) ?? null);
  // A selected row hidden by the filter is not shown as selected; it is again once visible.
  const shownSelection = visible.some((g) => g.key === selectedKey) ? selectedKey : null;
  // The status bar reports the latest attempt; kept results stay in the strip and table.
  const status: ScanStatus =
    state.phase === 'error' && state.error
      ? { kind: 'failed', message: state.error.message }
      : state.phase === 'success' && result
        ? { kind: 'done', sockets: result.sockets.length, durationMs: result.durationMs }
        : { kind: 'scanning' };

  function clearSearch() {
    setQuery('');
    setFilter('all');
  }
  const retry = () => void scan();

  // What the table area shows when it has no rows (SPEC §6 states 1, 3, 4 and 6).
  function tableState(): ReactNode {
    if (result === null)
      return state.phase === 'error' && state.error ? (
        <ScanFailedState message={state.error.message} busy={isScanning} onRetry={retry} />
      ) : (
        <SkeletonRows />
      );
    if (groups.length === 0) return <NoPortsState busy={isScanning} onRefresh={retry} />;
    return <NoMatchState query={query} filter={filter} onClear={clearSearch} />;
  }

  // State 6 with results kept: the latest scan failed, the earlier results stay below.
  const banner =
    result !== null && state.error && state.lastSuccessfulScanAt && state.phase !== 'success' ? (
      <ScanFailedBanner
        message={state.error.message}
        since={formatClock(state.lastSuccessfulScanAt)}
        busy={isScanning}
        onRetry={retry}
      />
    ) : null;

  return (
    <AppShell
      topBar={
        <TopBar
          platform={platform}
          autoRefresh={autoRefresh}
          onAutoRefreshChange={setAutoRefresh}
          refreshing={isScanning}
          onRefresh={() => void scan()}
        />
      }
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
            onClear={clearSearch}
            searchRef={searchRef}
          />
          {banner}
          <PortTable
            groups={visible}
            selectedKey={shownSelection}
            onSelect={(key) => {
              setSelectedKey(key);
              // While the panel is open, moving the selection updates it in place.
              if (opened !== null) setOpened(groups.find((g) => g.key === key) ?? null);
            }}
            onOpen={(key) => {
              setSelectedKey(key);
              setOpened(groups.find((g) => g.key === key) ?? null);
            }}
            busy={result === null && state.phase !== 'error'}
            empty={tableState()}
          />
        </>
      }
      details={
        opened && (
          <DetailsPanel
            group={liveOpen ?? opened}
            gone={liveOpen === null}
            refreshKey={result?.scannedAt ?? null}
            busy={isScanning}
            onRefresh={() => void scan()}
            onClose={() => {
              setOpened(null);
              focusSelectedRow();
            }}
            onTerminate={() => setConfirming(terminateTarget(liveOpen ?? opened, groups))}
          />
        )
      }
      dialog={
        <TerminateDialog
          target={confirming}
          onCancel={() => setConfirming(null)}
          // C6.4 calls terminate_process here; until then confirming only closes the dialog.
          onConfirm={() => setConfirming(null)}
        />
      }
      statusBar={
        <StatusBar
          status={status}
          warnings={result?.warnings ?? []}
          platform={platform}
          autoRefreshPaused={autoRefreshPaused}
        />
      }
    />
  );
}

export default App;
