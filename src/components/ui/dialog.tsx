// Dialog on the native <dialog> element instead of shadcn's Radix Dialog, whose scroll lock
// injects <style> tags that the production CSP blocks (C3.2 decision). showModal() gives the
// top layer, inert background and focus containment; Esc is routed to onClose so React state
// stays the single source of truth. On open, focus goes to the child marked data-autofocus
// (Cancel, for Terminate). Styled to the handoff's .ps-dialog and .ps-scrim.
import * as React from 'react';
import { cn } from '../../lib/utils';

type DialogProps = Omit<React.ComponentProps<'dialog'>, 'open' | 'title' | 'role'> & {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  /** alertdialog for confirmations that interrupt (Terminate). */
  role?: 'dialog' | 'alertdialog';
};

function Dialog({
  open,
  onClose,
  title,
  role = 'dialog',
  className,
  children,
  ...props
}: DialogProps) {
  const ref = React.useRef<HTMLDialogElement>(null);
  const titleId = React.useId();

  React.useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      // React's autoFocus fires while the dialog is still closed, so showModal() would focus
      // the first button instead. The safe choice (Cancel) is marked data-autofocus.
      dialog.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    }
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      data-slot="dialog"
      role={role === 'alertdialog' ? 'alertdialog' : undefined}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className={cn(
        'm-auto w-[440px] max-w-[calc(100%-48px)] animate-enter flex-col gap-3.5 rounded-xl border border-line-strong bg-raised p-5 text-fg shadow-dialog backdrop:animate-fade backdrop:bg-scrim open:flex',
        className,
      )}
      {...props}
    >
      <h2 id={titleId} className="text-xl font-semibold text-pretty [overflow-wrap:anywhere]">
        {title}
      </h2>
      {children}
    </dialog>
  );
}

function DialogFooter({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn('mt-0.5 flex items-center justify-between gap-3', className)}
      {...props}
    />
  );
}

export { Dialog, DialogFooter };
