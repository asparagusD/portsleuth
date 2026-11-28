import { useEffect, useState } from 'react';
import { AppShell } from './components/AppShell';
import { StatusBar, type ScanStatus } from './components/StatusBar';
import { SummaryStrip } from './components/SummaryStrip';
import { TablePlaceholder } from './components/TablePlaceholder';
import { TopBar } from './components/TopBar';
import { ping, scanListeningPorts } from './lib/api';
import { groupBindings, summarize } from './lib/grouping';
import type { AppError, ScanResult } from './lib/types';

type Scan =
  | { status: 'scanning' }
  | { status: 'done'; result: ScanResult }
  | { status: 'failed'; error: AppError };

const PLATFORM_LABEL = { windows: 'Windows', linux: 'Linux' } as const;

// Static shell (C3.3): one ping and one scan at launch, no refresh yet. C4.1 replaces this with
// the real scan state (refresh, busy, errors that keep the last results).
function App() {
  const [scan, setScan] = useState<Scan>({ status: 'scanning' });
  const [platform, setPlatform] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    ping().then(
      (reply) => active && setPlatform(PLATFORM_LABEL[reply.platform]),
      // No platform badge if the bridge fails; the scan reports the error in the status bar.
      () => {},
    );
    scanListeningPorts().then(
      (result) => active && setScan({ status: 'done', result }),
      (error: AppError) => active && setScan({ status: 'failed', error }),
    );
    return () => {
      active = false;
    };
  }, []);

  const result = scan.status === 'done' ? scan.result : null;
  const summary = result ? summarize(result.sockets) : null;
  const status: ScanStatus =
    scan.status === 'done'
      ? { kind: 'done', sockets: scan.result.sockets.length }
      : scan.status === 'failed'
        ? { kind: 'failed', message: scan.error.message }
        : { kind: 'scanning' };

  return (
    <AppShell
      topBar={<TopBar platform={platform} />}
      main={
        <>
          <SummaryStrip summary={summary} scannedAt={result?.scannedAt ?? null} />
          <TablePlaceholder rows={result ? groupBindings(result.sockets).length : null} />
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
