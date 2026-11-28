import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { Badge } from './badge';
import { Button } from './button';
import { Dialog, DialogFooter } from './dialog';
import { Switch } from './switch';
import { Toast } from './toast';

// jsdom has no showModal/close; stand in with the open attribute only.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
    this.removeAttribute('open');
  };
});

describe('Button', () => {
  it('defaults to type="button" so it never submits a form by accident', () => {
    render(<Button>Refresh</Button>);
    expect(screen.getByRole('button', { name: 'Refresh' })).toHaveProperty('type', 'button');
  });

  it('gives danger its own colours and focus outline', () => {
    render(<Button variant="danger">Terminate…</Button>);
    const cls = screen.getByRole('button').className;
    expect(cls).toContain('text-destructive');
    expect(cls).toContain('focus-visible:outline-destructive');
  });

  it('never removes the focus outline', () => {
    for (const variant of ['default', 'primary', 'ghost', 'danger'] as const) {
      const { unmount } = render(<Button variant={variant}>x</Button>);
      expect(screen.getByRole('button').className).not.toMatch(/outline-none|outline-hidden/);
      unmount();
    }
  });
});

describe('Switch', () => {
  it('is a switch that reports its state', () => {
    const onChange = vi.fn();
    render(<Switch aria-label="Auto-refresh" checked={false} onCheckedChange={onChange} />);
    const sw = screen.getByRole('switch', { name: 'Auto-refresh' });
    expect(sw.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(sw);
    expect(onChange).toHaveBeenCalledWith(true);
  });
});

describe('Badge', () => {
  it('uses a status colour only through a status variant', () => {
    render(
      <>
        <Badge>Windows</Badge>
        <Badge variant="warn">Partial</Badge>
      </>,
    );
    expect(screen.getByText('Windows').className).not.toMatch(/text-(ok|warn|denied|error)/);
    expect(screen.getByText('Partial').className).toContain('text-warn');
  });
});

function ConfirmHarness({ onClose }: { onClose: () => void }) {
  const [open, setOpen] = useState(true);
  return (
    <Dialog
      open={open}
      role="alertdialog"
      title="Terminate node.exe?"
      onClose={() => {
        onClose();
        setOpen(false);
      }}
    >
      <DialogFooter>
        <Button variant="danger">Terminate node.exe</Button>
        <Button isDefault data-autofocus>
          Cancel
        </Button>
      </DialogFooter>
    </Dialog>
  );
}

describe('Dialog', () => {
  it('opens as a labelled alertdialog with the safe button focused', () => {
    render(<ConfirmHarness onClose={() => {}} />);
    const dialog = screen.getByRole('alertdialog', { name: 'Terminate node.exe?' });
    expect(dialog.hasAttribute('open')).toBe(true);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Cancel' }));
  });

  it('routes Esc (the cancel event) to onClose and closes', () => {
    const onClose = vi.fn();
    render(<ConfirmHarness onClose={onClose} />);
    const dialog = screen.getByRole('alertdialog');
    fireEvent(dialog, new Event('cancel', { cancelable: true }));
    expect(onClose).toHaveBeenCalledOnce();
    expect(dialog.hasAttribute('open')).toBe(false);
  });
});

describe('Toast', () => {
  it('shows title and body and offers a labelled dismiss button', () => {
    const onDismiss = vi.fn();
    render(
      <Toast tone="ok" title="node.exe terminated" onDismiss={onDismiss}>
        Port 3000 is free.
      </Toast>,
    );
    expect(screen.getByText('node.exe terminated')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(onDismiss).toHaveBeenCalledOnce();
  });
});
