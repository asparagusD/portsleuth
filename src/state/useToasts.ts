// Toast queue for terminate results (SHAPE.md gap, decided in C6.4): newest on top, at most
// three; a success leaves after 5 s, anything else stays until dismissed, so a refusal is never
// missed. Timers are cleared on dismiss and on unmount.
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ToastContent } from '../lib/terminateToast';

export const MAX_TOASTS = 3;
export const SUCCESS_TOAST_MS = 5000;

export interface ToastItem extends ToastContent {
  id: number;
}

export function useToasts() {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextId = useRef(1);
  const timers = useRef(new Map<number, number>());

  const dismiss = useCallback((id: number) => {
    window.clearTimeout(timers.current.get(id));
    timers.current.delete(id);
    setToasts((list) => list.filter((t) => t.id !== id));
  }, []);

  const push = useCallback(
    (toast: ToastContent) => {
      const id = nextId.current++;
      // Pure updater (StrictMode may run it twice). A success pushed out early keeps its timer,
      // whose dismiss then finds nothing to remove.
      setToasts((list) => [{ ...toast, id }, ...list].slice(0, MAX_TOASTS));
      if (toast.tone === 'ok') {
        timers.current.set(
          id,
          window.setTimeout(() => dismiss(id), SUCCESS_TOAST_MS),
        );
      }
    },
    [dismiss],
  );

  useEffect(() => {
    const pending = timers.current;
    return () => {
      for (const timer of pending.values()) window.clearTimeout(timer);
      pending.clear();
    };
  }, []);

  return { toasts, push, dismiss };
}
