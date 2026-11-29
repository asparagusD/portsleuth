// Scan state for the window (SPEC §5.2): a plain reducer, no state library. One scan at a
// time; a failed scan keeps the last good results and exposes the error beside them.
import { useCallback, useEffect, useMemo, useReducer, useRef } from 'react';
import { scanListeningPorts } from '../lib/api';
import { type BindingGroup, groupBindings, type ScanSummary, summarize } from '../lib/grouping';
import type { AppError, ScanResult } from '../lib/types';

/**
 * idle → loading (first scan) → success | error. Once a scan has succeeded, later scans run as
 * "refreshing" with the previous results still visible.
 */
export type ScanPhase = 'idle' | 'loading' | 'refreshing' | 'success' | 'error';

export interface ScanState {
  phase: ScanPhase;
  /** The last successful scan; kept through later failures. */
  result: ScanResult | null;
  /** The last failure; cleared by the next success, kept while a retry runs. */
  error: AppError | null;
  /** `scannedAt` of `result`, as reported by the backend. */
  lastSuccessfulScanAt: string | null;
  /** Local time (ISO) when the latest scan was started. */
  lastAttemptAt: string | null;
}

export type ScanAction =
  | { type: 'started'; at: string }
  | { type: 'succeeded'; result: ScanResult }
  | { type: 'failed'; error: AppError };

export const INITIAL_SCAN_STATE: ScanState = {
  phase: 'idle',
  result: null,
  error: null,
  lastSuccessfulScanAt: null,
  lastAttemptAt: null,
};

export function isInFlight(phase: ScanPhase): boolean {
  return phase === 'loading' || phase === 'refreshing';
}

/** Pure transitions. Events that do not fit the current phase return the same state object. */
export function scanReducer(state: ScanState, action: ScanAction): ScanState {
  switch (action.type) {
    case 'started':
      if (isInFlight(state.phase)) return state; // never two scans at once
      return {
        ...state,
        phase: state.result ? 'refreshing' : 'loading',
        lastAttemptAt: action.at,
      };
    case 'succeeded':
      if (!isInFlight(state.phase)) return state;
      return {
        phase: 'success',
        result: action.result,
        error: null,
        lastSuccessfulScanAt: action.result.scannedAt,
        lastAttemptAt: state.lastAttemptAt,
      };
    case 'failed':
      if (!isInFlight(state.phase)) return state;
      return { ...state, phase: 'error', error: action.error };
  }
}

export interface UseScanOptions {
  /** Injected in tests; the app uses the real api.ts call. */
  scanner?: () => Promise<ScanResult>;
  /** Clock for `lastAttemptAt`; injected in tests. */
  now?: () => string;
}

export interface UseScan {
  state: ScanState;
  /** True while a scan runs; the Refresh button stays disabled. */
  isScanning: boolean;
  /** Binding groups of the kept result (empty before the first success). */
  groups: BindingGroup[];
  /** Summary counts of the kept result (null before the first success). */
  summary: ScanSummary | null;
  /** Starts a scan unless one is already running; never rejects. */
  scan: () => Promise<void>;
  /**
   * Waits for any running scan, then scans again, so a change (a terminated process) is
   * always seen. Resolves with that scan's result, or null if it failed; never rejects.
   */
  rescan: () => Promise<ScanResult | null>;
}

const isoNow = () => new Date().toISOString();

/**
 * Scans once on mount, then on every `scan()` call. The options are read once, on the first
 * render, so `scan` stays the same function for the hook's lifetime.
 */
export function useScan({
  scanner = scanListeningPorts,
  now = isoNow,
}: UseScanOptions = {}): UseScan {
  const [state, dispatch] = useReducer(scanReducer, INITIAL_SCAN_STATE);
  const options = useRef({ scanner, now });
  // The reducer ignores overlapping starts, but the ref also stops the second backend call
  // (a second click in the same tick does not see the state update yet).
  const inFlight = useRef<Promise<ScanResult | null> | null>(null);
  const mounted = useRef(true);

  /** Starts a scan unless one runs; null when one was already running or this one failed. */
  const start = useCallback(async (): Promise<ScanResult | null> => {
    if (inFlight.current) return null;
    const run = (async () => {
      dispatch({ type: 'started', at: options.current.now() });
      try {
        const result = await options.current.scanner();
        if (mounted.current) dispatch({ type: 'succeeded', result });
        return result;
      } catch (reason) {
        // api.ts rejects only with AppError.
        if (mounted.current) dispatch({ type: 'failed', error: reason as AppError });
        return null;
      } finally {
        inFlight.current = null;
      }
    })();
    inFlight.current = run;
    return run;
  }, []);

  const scan = useCallback(async () => {
    await start();
  }, [start]);

  const rescan = useCallback(async () => {
    while (inFlight.current) await inFlight.current;
    return start();
  }, [start]);

  // Launch scan. Under StrictMode the effect runs twice; the in-flight ref makes the second
  // run a no-op, so the backend sees one scan.
  useEffect(() => {
    mounted.current = true;
    void scan();
    return () => {
      mounted.current = false;
    };
  }, [scan]);

  const result = state.result;
  const groups = useMemo(() => (result ? groupBindings(result.sockets) : []), [result]);
  const summary = useMemo(() => (result ? summarize(result.sockets) : null), [result]);

  return { state, isScanning: isInFlight(state.phase), groups, summary, scan, rescan };
}
