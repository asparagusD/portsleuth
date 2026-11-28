// Auto-refresh (SPEC §5.2, Resolution 1): off at every launch, 5 s when on, paused while the
// terminate dialog is open or the window is hidden. The next scan is scheduled 5 s after the
// previous one *ends*, so a slow scan can never overlap the next. WebView2 does not report a
// minimised window as hidden, so `skip` asks the backend right before each automatic scan.
import { useEffect, useRef, useSyncExternalStore } from 'react';

export const AUTO_REFRESH_MS = 5000;

export interface AutoRefreshOptions {
  enabled: boolean;
  /** Dialog open or window hidden. */
  paused: boolean;
  /** No timer runs while a scan (manual or automatic) is in flight. */
  isScanning: boolean;
  scan: () => void;
  /**
   * Asked when the timer fires; true skips this scan and asks again 5 s later (the window is
   * minimised). A rejected check counts as false, so auto-refresh never stops on a guess.
   */
  skip?: () => Promise<boolean>;
}

export function useAutoRefresh({
  enabled,
  paused,
  isScanning,
  scan,
  skip,
}: AutoRefreshOptions): void {
  // The latest functions, without restarting the timer when their identity changes.
  const scanRef = useRef(scan);
  const skipRef = useRef(skip);
  useEffect(() => {
    scanRef.current = scan;
    skipRef.current = skip;
  }, [scan, skip]);

  useEffect(() => {
    if (!enabled || paused || isScanning) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    const arm = () => {
      timer = setTimeout(async () => {
        const check = skipRef.current;
        const skipNow = check ? await check().catch(() => false) : false;
        if (cancelled) return; // switched off, paused or unmounted while asking
        if (skipNow) arm();
        else scanRef.current();
      }, AUTO_REFRESH_MS);
    };
    arm();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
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
