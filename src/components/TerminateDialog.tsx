// Terminate confirmation (SPEC §5.5, handoff .ps-dialog, termination-safety skill). States what
// will end and that Windows ends it at once. Cancel holds focus and the default ring, so Enter
// on open cancels; Enter on Terminate is blocked, so it takes a click or Tab then Space. Esc and
// a click on the backdrop cancel. Two actions only: no "don't ask again", nothing in bulk.
import { TriangleAlert } from 'lucide-react';
import { useEffect, useId, useState, type MouseEvent } from 'react';
import { Button } from './ui/button';
import { Dialog, DialogFooter } from './ui/dialog';
import { iconProps } from './ui/icon';
import { Kbd } from './ui/kbd';

/** What the dialog asks about, as the scan saw it. */
export interface TerminateTarget {
  name: string;
  pid: number;
  /** null when the path could not be read. */
  path: string | null;
  /** Every port this PID listens on in the current scan. */
  ports: number[];
}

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

export function TerminateDialog({
  target,
  ...actions
}: { target: TerminateTarget | null } & Actions) {
  return target === null ? null : <OpenDialog target={target} {...actions} />;
}

function OpenDialog({ target, onCancel, onConfirm }: { target: TerminateTarget } & Actions) {
  const warningId = useId();
  // Read during the first render, before the dialog moves focus to Cancel.
  const [opener] = useState(() =>
    document.activeElement instanceof HTMLElement ? document.activeElement : null,
  );
  // A modal <dialog> removed from the page does not hand focus back by itself.
  useEffect(() => () => opener?.focus(), [opener]);
  const { name, pid, path, ports } = target;

  return (
    <Dialog
      open
      role="alertdialog"
      title={`Terminate ${name}?`}
      aria-describedby={warningId}
      onClose={onCancel}
      onClick={(e) => {
        if (onBackdrop(e)) onCancel();
      }}
    >
      <dl className="m-0 grid grid-cols-[92px_minmax(0,1fr)] gap-x-3 gap-y-1.5">
        <dt className="text-xs text-fg-3">Process</dt>
        <dd className="m-0 min-w-0 break-words">{name}</dd>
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

      <DialogFooter>
        <Button
          variant="danger"
          onClick={onConfirm}
          onKeyDown={(e) => {
            // Enter never terminates (termination-safety): a click, or Tab then Space.
            if (e.key === 'Enter') e.preventDefault();
          }}
        >
          Terminate {name}
        </Button>
        <Button isDefault data-autofocus onClick={onCancel}>
          Cancel <Kbd>Esc</Kbd>
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
