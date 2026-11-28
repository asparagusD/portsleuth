import { useEffect, useState } from 'react';
import { AppShell } from './components/AppShell';
import { StatusBar, type ScanStatus } from './components/StatusBar';
import { SummaryStrip } from './components/SummaryStrip';
import { TablePlaceholder } from './components/TablePlaceholder';
import { TopBar } from './components/TopBar';
import { ping } from './lib/api';
import { useScan } from './state/useScan';

const PLATFORM_LABEL = { windows: 'Windows', linux: 'Linux' } as const;

// Window root: one ping at launch for the platform badge; scan state comes from useScan (C4.1),
// which scans at launch and keeps the last results when a later scan fails.
function App() {
  const { state, groups, summary } = useScan();
  const [platform, setPlatform] = useState<string | null>(null);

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
          <TablePlaceholder rows={result ? groups.length : null} />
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
