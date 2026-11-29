// The confirmed-termination flow (SPEC §5.5): open the confirmation, send exactly one
// terminate_process(pid, scan-time identity) per confirm, keep the dialog up while it runs,
// then close it, rescan and report the result as a toast. Never retries.
import { useCallback, useRef, useState } from 'react';
import { terminateProcess } from '../lib/api';
import { terminateToast, type TerminateTarget, type ToastContent } from '../lib/terminateToast';
import type { AppError, OperationResult, ScanResult } from '../lib/types';

export function useTerminate({
  rescan,
  notify,
  onTerminated,
  onRescanned,
}: {
  /** Scans after any running scan; null when it failed. */
  rescan: () => Promise<ScanResult | null>;
  notify: (toast: ToastContent) => void;
  /** Called once the backend confirms the process exited (the panel closes). */
  onTerminated: () => void;
  /**
   * Called after the rescan that follows a confirmed exit, when the terminated rows are gone,
   * so focus can move to the table without landing on a row the rescan then removes (C6.5).
   */
  onRescanned: () => void;
}) {
  const [target, setTarget] = useState<TerminateTarget | null>(null);
  const [busy, setBusy] = useState(false);
  // State updates land after this tick; the ref stops a second confirm in the same one.
  const inFlight = useRef(false);

  const open = useCallback((next: TerminateTarget) => {
    if (!inFlight.current) setTarget(next);
  }, []);

  const cancel = useCallback(() => {
    if (!inFlight.current) setTarget(null);
  }, []);

  const confirm = useCallback(async () => {
    if (target === null || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    let result: OperationResult | AppError;
    try {
      result = await terminateProcess(target.pid, target.identity);
    } catch (reason) {
      // api.ts rejects only with AppError (a bridge or internal failure).
      result = reason as AppError;
    }
    inFlight.current = false;
    setBusy(false);
    setTarget(null);
    const terminated = 'outcome' in result && result.outcome === 'terminated';
    if (terminated) onTerminated();
    const fresh = await rescan();
    notify(terminateToast(target, result, fresh));
    if (terminated) onRescanned();
  }, [target, rescan, notify, onTerminated, onRescanned]);

  return { target, busy, open, cancel, confirm };
}
