// Toast stack (handoff .ps-toast placement): bottom right, 16 px in, above the 28 px status bar,
// newest on top. While the details panel is open the stack moves to the main column's corner,
// so a failure that stays until dismissed never covers the panel's Terminate… or path. A
// success is announced politely (status); every other result is an alert.
import { useLayoutEffect, useRef } from 'react';
import type { ToastItem } from '../state/useToasts';
import { cn } from '../lib/utils';
import { Toast } from './ui/toast';

/**
 * One toast that, if it holds focus when it goes (Dismiss, or a success timing out), passes
 * focus on first: to a neighbouring toast's Dismiss, else back to the app. Without this, focus
 * fell to the page (C7.2). Layout-effect cleanups run before React removes the node, so focus
 * can still be read and moved here.
 */
function FocusSafeToast({
  toast,
  onDismiss,
  onFocusLost,
}: {
  toast: ToastItem;
  onDismiss: (id: number) => void;
  onFocusLost: () => void;
}) {
  const node = useRef<HTMLDivElement>(null);
  const focusLost = useRef(onFocusLost);
  useLayoutEffect(() => {
    focusLost.current = onFocusLost;
  });
  useLayoutEffect(() => {
    const el = node.current;
    return () => {
      if (!el?.contains(document.activeElement)) return;
      const sibling = [el.nextElementSibling, el.previousElementSibling].find(
        (s): s is HTMLElement => s instanceof HTMLElement && s.dataset.slot === 'toast',
      );
      const next = sibling?.querySelector<HTMLElement>('button');
      if (next) next.focus();
      else focusLost.current();
    };
  }, []);
  return (
    <Toast
      ref={node}
      role={toast.tone === 'ok' ? 'status' : 'alert'}
      tone={toast.tone}
      title={toast.title}
      detail={toast.detail}
      onDismiss={() => onDismiss(toast.id)}
      className="pointer-events-auto"
    >
      {toast.body}
    </Toast>
  );
}

export function Toaster({
  toasts,
  besidePanel,
  onDismiss,
  onFocusLost,
}: {
  toasts: ToastItem[];
  /** The details panel (312 px, 360 px from 1200 px wide) is open. */
  besidePanel: boolean;
  onDismiss: (id: number) => void;
  /** The last toast that held focus went away: put focus somewhere useful in the app. */
  onFocusLost: () => void;
}) {
  return (
    <section
      aria-label="Notifications"
      className={cn(
        'pointer-events-none fixed bottom-11 z-10 flex flex-col items-end gap-2',
        besidePanel ? 'right-[328px] min-[1200px]:right-[376px]' : 'right-4',
      )}
    >
      {toasts.map((t) => (
        <FocusSafeToast key={t.id} toast={t} onDismiss={onDismiss} onFocusLost={onFocusLost} />
      ))}
    </section>
  );
}
