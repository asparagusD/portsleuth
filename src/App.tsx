import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { AppShell } from './components/AppShell';
import { DetailsPanel } from './components/DetailsPanel';
import { PortTable } from './components/PortTable';
import { StatusBar, type ScanStatus } from './components/StatusBar';
import { TerminateDialog } from './components/TerminateDialog';
import { Toaster } from './components/Toaster';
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
import { describeError } from './lib/errors';
import { countLabel, filterCounts, filterGroups, type QuickFilter } from './lib/filter';
import type { BindingGroup } from './lib/grouping';
import type { TerminateTarget } from './lib/terminateToast';
import { useAutoRefresh, useDocumentVisible } from './state/useAutoRefresh';
import { useScan } from './state/useScan';
import { useTheme } from './state/useTheme';
import { useTerminate } from './state/useTerminate';
import { useToasts } from './state/useToasts';

const PLATFORM_LABEL = { windows: 'Windows', linux: 'Linux' } as const;

/**
 * The confirmation's subject: the group's process, every port its PID holds right now, and the
 * identity the scan captured (sent back unchanged). null without an identity: such a row's
 * Terminate… is inert, and nothing can be sent for it.
 */
function terminateTarget(group: BindingGroup, groups: BindingGroup[]): TerminateTarget | null {
  const identity = group.process.processIdentity;
  if (group.pid === null || identity === null) return null;
  const path = group.process.executablePath;
  const ports = [...new Set(groups.filter((g) => g.pid === group.pid).map((g) => g.port))];
  return {
    name: group.process.processName ?? path?.split('\\').pop() ?? `PID ${group.pid}`,
    pid: group.pid,
    path,
    ports: (ports.length > 0 ? ports : [group.port]).sort((a, b) => a - b),
    identity,
  };
}

/**
 * Puts focus back on the selected row, e.g. after the details panel closes; on the table's
 * focusable row when the selected one is gone (a terminated process).
 */
function focusSelectedRow() {
  const grid = '[role="grid"] [role="row"]';
  (
    document.querySelector<HTMLElement>(`${grid}[aria-selected="true"]`) ??
    document.querySelector<HTMLElement>(`${grid}[tabindex="0"]`)
  )?.focus();
}

// Window root: one ping at launch for the platform badge; scan state comes from useScan (C4.1),
// which scans at launch and keeps the last results when a later scan fails.
function App() {
  const { state, isScanning, groups, summary, scan, rescan } = useScan();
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
  const [theme, setTheme] = useTheme();
  const toasts = useToasts();
  // Bumped after the rescan that follows a confirmed exit: focus then goes to the table, whose
  // terminated rows are already gone (focusing earlier lands on a row the rescan removes, and
  // focus falls to the page: C6.5, DEBUG_LOG).
  const [refocusTable, setRefocusTable] = useState(0);
  const terminate = useTerminate({
    rescan,
    notify: toasts.push,
    // Its row is gone; the panel would only say "not running".
    onTerminated: () => setOpened(null),
    onRescanned: () => setRefocusTable((n) => n + 1),
  });
  const dialogOpen = terminate.target !== null;
  useEffect(() => {
    if (refocusTable > 0) focusSelectedRow();
  }, [refocusTable]);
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
  // scan, or while the terminate dialog is open, starts nothing.
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'F5' && !e.ctrlKey && !e.altKey && !e.metaKey) {
        e.preventDefault();
        if (!dialogOpen) void scan();
      } else if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [scan, dialogOpen]);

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
  // What the latest failure says, in the words of errors.ts (C7.1).
  const scanError = state.error ? describeError(state.error, 'scan') : null;
  // The status bar reports the latest attempt; kept results stay in the strip and table.
  const status: ScanStatus =
    state.phase === 'error' && scanError
      ? { kind: 'failed', title: scanError.title, message: scanError.message }
      : state.phase === 'success' && result
        ? { kind: 'done', sockets: result.sockets.length, durationMs: result.durationMs }
        : { kind: 'scanning' };

  // ↓ or Enter in the search: select and focus the first row in the table's sort order. Enter
  // also opens it when it is the only match; focus stays on the row, as with Enter on a row.
  function enterResults(open: boolean) {
    const first = document.querySelector<HTMLElement>('[role="grid"] [data-row="0"]');
    const group = groups.find((g) => g.key === first?.dataset.key);
    if (!first || !group) return;
    setSelectedKey(group.key);
    if (opened !== null || (open && visible.length === 1)) setOpened(group);
    first.focus();
  }

  function clearSearch() {
    setQuery('');
    setFilter('all');
  }
  const retry = () => void scan();

  // What the table area shows when it has no rows (SPEC §6 states 1, 3, 4 and 6).
  function tableState(): ReactNode {
    if (result === null)
      return state.phase === 'error' && scanError ? (
        <ScanFailedState error={scanError} busy={isScanning} onRetry={retry} />
      ) : (
        <SkeletonRows />
      );
    if (groups.length === 0) return <NoPortsState busy={isScanning} onRefresh={retry} />;
    return <NoMatchState query={query} filter={filter} onClear={clearSearch} />;
  }

  // State 6 with results kept: the latest scan failed, the earlier results stay below.
  const banner =
    result !== null && scanError && state.lastSuccessfulScanAt && state.phase !== 'success' ? (
      <ScanFailedBanner
        error={scanError}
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
          theme={theme}
          onThemeChange={setTheme}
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
            onEnterResults={enterResults}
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
          {/* Enter opens the panel but keeps focus on the row, so say that it opened (Narrator
              heard nothing otherwise; UI Automation check, C7.2). Always mounted, so the change
              is announced; a rescan keeps the same port and says nothing new. */}
          <p role="status" data-testid="panel-announcer" className="sr-only">
            {opened ? `Details for port ${opened.port} open. Press Tab to read them.` : ''}
          </p>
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
            onTerminate={(caution) => {
              const target = terminateTarget(liveOpen ?? opened, groups);
              if (target) terminate.open({ ...target, caution });
            }}
          />
        )
      }
      dialog={
        <>
          <TerminateDialog
            target={terminate.target}
            busy={terminate.busy}
            onCancel={terminate.cancel}
            onConfirm={() => void terminate.confirm()}
          />
          <Toaster
            toasts={toasts.toasts}
            besidePanel={opened !== null}
            onDismiss={toasts.dismiss}
            onFocusLost={focusSelectedRow}
          />
        </>
      }
      statusBar={
        <StatusBar
          status={status}
          warnings={result?.warnings ?? []}
          platform={platform}
          autoRefresh={autoRefresh}
          autoRefreshPaused={autoRefreshPaused}
        />
      }
    />
  );
}

export default App;
