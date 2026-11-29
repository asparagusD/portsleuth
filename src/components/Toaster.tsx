// Toast stack (handoff .ps-toast placement): bottom right, 16 px in, above the 28 px status bar,
// newest on top. While the details panel is open the stack moves to the main column's corner,
// so a failure that stays until dismissed never covers the panel's Terminate… or path. A
// success is announced politely (status); every other result is an alert.
import type { ToastItem } from '../state/useToasts';
import { cn } from '../lib/utils';
import { Toast } from './ui/toast';

export function Toaster({
  toasts,
  besidePanel,
  onDismiss,
}: {
  toasts: ToastItem[];
  /** The details panel (312 px, 360 px from 1200 px wide) is open. */
  besidePanel: boolean;
  onDismiss: (id: number) => void;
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
        <Toast
          key={t.id}
          role={t.tone === 'ok' ? 'status' : 'alert'}
          tone={t.tone}
          title={t.title}
          detail={t.detail}
          onDismiss={() => onDismiss(t.id)}
          className="pointer-events-auto"
        >
          {t.body}
        </Toast>
      ))}
    </section>
  );
}
