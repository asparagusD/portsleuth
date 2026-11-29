// Terminate confirmation (SPEC §5.5, handoff .ps-dialog, termination-safety skill). States what
// will end and that Windows ends it at once. Cancel holds focus and the default ring, so Enter
// on open cancels; Enter on Terminate is blocked, so it takes a click or Tab then Space. Esc and
// a click on the backdrop cancel. Two actions only: no "don't ask again", nothing in bulk.
// While the request runs (busy), both buttons are disabled and Esc and the backdrop do nothing.
import { TriangleAlert } from 'lucide-react';
import { useEffect, useId, useRef, useState, type MouseEvent } from 'react';
import type { TerminateTarget } from '../lib/terminateToast';
import { Button } from './ui/button';
import { Dialog, DialogFooter } from './ui/dialog';
import { iconProps } from './ui/icon';
import { Kbd } from './ui/kbd';

export type { TerminateTarget };

/** True when a click on the <dialog> element landed on its backdrop, not on the box. */
function onBackdrop(e: MouseEvent<HTMLDialogElement>): boolean {
  if (e.target !== e.currentTarget) return false;
  const box = e.currentTarget.getBoundingClientRect();
  return (
    e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom
  );
}

interface Actions {
  onCancel: () => void;
  onConfirm: () => void;
}

type Props = {
  /** The request is in flight: no button works and the dialog cannot be dismissed. */
  busy: boolean;
} & Actions;

export function TerminateDialog({ target, ...props }: { target: TerminateTarget | null } & Props) {
  return target === null ? null : <OpenDialog target={target} {...props} />;
}

function OpenDialog({ target, busy, onCancel, onConfirm }: { target: TerminateTarget } & Props) {
  const warningId = useId();
  const cautionId = useId();
  const content = useRef<HTMLDListElement>(null);
  // Read during the first render, before the dialog moves focus to Cancel.
  const [opener] = useState(() =>
    document.activeElement instanceof HTMLElement ? document.activeElement : null,
  );
  // A modal <dialog> removed from the page does not hand focus back by itself.
  // If the opener left the page meanwhile (the panel closed after a success), the app decides.
  useEffect(
    () => () => {
      if (opener?.isConnected) opener.focus();
    },
    [opener],
  );
  // The focused button is about to be disabled; keep focus inside the dialog, not on the page.
  useEffect(() => {
    if (busy) content.current?.closest('dialog')?.focus();
  }, [busy]);
  const { name, pid, path, ports } = target;

  return (
    <Dialog
      open
      role="alertdialog"
      title={`Terminate ${name}?`}
      aria-describedby={target.caution ? `${warningId} ${cautionId}` : warningId}
      aria-busy={busy}
      tabIndex={-1}
      onClose={() => {
        if (!busy) onCancel();
      }}
      onClick={(e) => {
        if (!busy && onBackdrop(e)) onCancel();
      }}
    >
      <dl ref={content} className="m-0 grid grid-cols-[92px_minmax(0,1fr)] gap-x-3 gap-y-1.5">
        <dt className="text-xs text-fg-3">Process</dt>
        <dd className="m-0 min-w-0 [overflow-wrap:anywhere]">{name}</dd>
        <dt className="text-xs text-fg-3">PID</dt>
        <dd className="num m-0">{pid}</dd>
        <dt className="text-xs text-fg-3">Path</dt>
        <dd className={path === null ? 'num m-0 text-fg-3' : 'num m-0 min-w-0 break-all'}>
          {path ?? 'Unavailable'}
        </dd>
        <dt className="text-xs text-fg-3">Ports held</dt>
        <dd className="num m-0">{ports.join(', ')}</dd>
      </dl>

      <div
        id={warningId}
        className="flex gap-2.5 rounded-md border border-warn/40 bg-warn/9 px-3 py-2.5 text-[12.5px] leading-[18px]"
      >
        <TriangleAlert {...iconProps} className="mt-0.5 shrink-0 text-warn" />
        <p>
          <strong className="font-semibold">
            Unsaved data will be lost and work in progress stops.
          </strong>{' '}
          <span>Windows ends the process immediately; it can't save its work first.</span>
        </p>
      </div>

      {/* Resolution 6's second callout, for a service account's process or one under the
          Windows directory (backend tier "caution"). Its "Windows will probably refuse"
          sentence is left out: the guard already refuses more privileged processes, and the
          rest would be a guess. */}
      {target.caution && (
        <div
          id={cautionId}
          className="flex gap-2.5 rounded-md border border-denied/40 bg-denied/9 px-3 py-2.5 text-[12.5px] leading-[18px]"
        >
          <TriangleAlert {...iconProps} className="mt-0.5 shrink-0 text-denied" />
          <p>
            <strong className="font-semibold">This is a Windows or service process.</strong>{' '}
            <span>Other programs may depend on it.</span>
          </p>
        </div>
      )}

      <p role="status" className="sr-only">
        {busy ? `Terminating ${name}…` : ''}
      </p>

      <DialogFooter>
        {/* A long program name is cut here only; the title and Process row show it in full. */}
        <Button
          variant="danger"
          className="min-w-0 shrink"
          title={busy ? undefined : `Terminate ${name}`}
          disabled={busy}
          onClick={onConfirm}
          onKeyDown={(e) => {
            // Enter never terminates (termination-safety): a click, or Tab then Space.
            if (e.key === 'Enter') e.preventDefault();
          }}
        >
          {busy && (
            <span aria-hidden="true" className="size-1.5 animate-pulse rounded-full bg-current" />
          )}
          <span className="truncate">{busy ? `Terminating ${name}…` : `Terminate ${name}`}</span>
        </Button>
        {/* The keycap is visual; screen readers get Esc from aria-keyshortcuts, so the button
            is read as "Cancel", not "Cancel Esc" (UI Automation check, C7.2). */}
        <Button
          isDefault
          data-autofocus
          disabled={busy}
          aria-keyshortcuts="Escape"
          onClick={onCancel}
        >
          Cancel <Kbd aria-hidden="true">Esc</Kbd>
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
