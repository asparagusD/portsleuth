// Auto-refresh (SPEC §5.2, Resolution 1): off at every launch, 5 s when on, paused while the
// terminate dialog is open or the window is hidden. The next scan is scheduled 5 s after the
// previous one *ends*, so a slow scan can never overlap the next.
import { useEffect, useRef, useSyncExternalStore } from 'react';

export const AUTO_REFRESH_MS = 5000;

export interface AutoRefreshOptions {
  enabled: boolean;
  /** Dialog open or window hidden. */
  paused: boolean;
  /** No timer runs while a scan (manual or automatic) is in flight. */
  isScanning: boolean;
  scan: () => void;
}

export function useAutoRefresh({ enabled, paused, isScanning, scan }: AutoRefreshOptions): void {
  // The latest scan function, without restarting the timer when its identity changes.
  const scanRef = useRef(scan);
  useEffect(() => {
    scanRef.current = scan;
  }, [scan]);

  useEffect(() => {
    if (!enabled || paused || isScanning) return;
    const timer = setTimeout(() => scanRef.current(), AUTO_REFRESH_MS);
    return () => clearTimeout(timer);
  }, [enabled, paused, isScanning]);
}

function subscribe(onChange: () => void): () => void {
  document.addEventListener('visibilitychange', onChange);
  return () => document.removeEventListener('visibilitychange', onChange);
}

/** False while the window is minimised or otherwise hidden (document.visibilityState). */
export function useDocumentVisible(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => document.visibilityState !== 'hidden',
    () => true,
  );
}
