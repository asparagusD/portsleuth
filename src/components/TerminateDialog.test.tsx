import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { TerminateDialog, type TerminateTarget } from './TerminateDialog';

// jsdom has no showModal/close; stand in with the open attribute only.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
    this.removeAttribute('open');
  };
});

const NODE: TerminateTarget = {
  name: 'node.exe',
  pid: 18452,
  path: 'C:\\Program Files\\nodejs\\node.exe',
  ports: [3000, 9229],
  identity: {
    pid: 18452,
    startTime: '2026-11-29T08:14:03Z',
    exePath: 'C:\\Program Files\\nodejs\\node.exe',
  },
};

function renderDialog(target: TerminateTarget | null = NODE, busy = false) {
  const onCancel = vi.fn();
  const onConfirm = vi.fn();
  render(<TerminateDialog target={target} busy={busy} onCancel={onCancel} onConfirm={onConfirm} />);
  return { onCancel, onConfirm };
}

// The value cell that follows a label in the key-value list.
function field(label: string): HTMLElement {
  return screen.getByText(label, { selector: 'dt' }).nextElementSibling as HTMLElement;
}

const terminateButton = () => screen.getByRole('button', { name: 'Terminate node.exe' });
const cancelButton = () => screen.getByRole('button', { name: /^Cancel/ });

describe('TerminateDialog', () => {
  it('renders nothing while there is no target', () => {
    renderDialog(null);
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('names the process, PID, path and ports held, in mono for the data', () => {
    renderDialog();
    const dialog = screen.getByRole('alertdialog', { name: 'Terminate node.exe?' });
    expect(dialog.hasAttribute('open')).toBe(true);
    expect(field('Process').textContent).toBe('node.exe');
    expect(field('PID').textContent).toBe('18452');
    expect(field('Path').textContent).toBe('C:\\Program Files\\nodejs\\node.exe');
    expect(field('Ports held').textContent).toBe('3000, 9229');
    for (const label of ['PID', 'Path', 'Ports held']) {
      expect(field(label).className).toContain('num');
    }
  });

  it('warns plainly that termination is immediate and unsaved work is lost', () => {
    renderDialog();
    const dialog = screen.getByRole('alertdialog');
    const warning = within(dialog).getByText(/^Windows ends the process immediately/);
    expect(warning.textContent).toBe(
      "Windows ends the process immediately; it can't save its work first.",
    );
    expect(dialog.textContent).toContain('Unsaved data will be lost and work in progress stops.');
    // The warning is part of what the alert dialog announces.
    const describedBy = dialog.getAttribute('aria-describedby');
    expect(describedBy && document.getElementById(describedBy)?.textContent).toContain(
      'Windows ends the process immediately',
    );
  });

  it('renders "Unavailable" when the path could not be read', () => {
    renderDialog({ ...NODE, path: null });
    expect(field('Path').textContent).toBe('Unavailable');
    expect(field('Path').className).toContain('text-fg-3');
  });

  it('focuses Cancel by default, with the default ring', () => {
    renderDialog();
    expect(document.activeElement).toBe(cancelButton());
    expect(cancelButton().className).toContain('ring-primary');
    expect(terminateButton().className).toContain('text-destructive');
  });

  it('reads Cancel as "Cancel" with Esc as its shortcut, not "Cancel Esc" (C7.2)', () => {
    renderDialog();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBe(cancelButton());
    expect(cancelButton().getAttribute('aria-keyshortcuts')).toBe('Escape');
  });

  it('adds the service-process warning only for a caution process, and Cancel stays default', () => {
    renderDialog();
    expect(screen.queryByText('This is a Windows or service process.')).toBeNull();
  });

  it('a caution process: second callout, announced with the first; Cancel still focused', () => {
    renderDialog({ ...NODE, caution: true });
    const dialog = screen.getByRole('alertdialog');
    expect(within(dialog).getByText('This is a Windows or service process.')).toBeTruthy();
    const described = dialog
      .getAttribute('aria-describedby')!
      .split(' ')
      .map((id) => document.getElementById(id)?.textContent ?? '');
    expect(described).toEqual([
      expect.stringMatching(/^Unsaved data will be lost/),
      'This is a Windows or service process. Other programs may depend on it.',
    ]);
    expect(document.activeElement).toBe(cancelButton());
  });

  it('describes the dialog with its warning', () => {
    renderDialog();
    const dialog = screen.getByRole('alertdialog', { name: 'Terminate node.exe?' });
    const warning = document.getElementById(dialog.getAttribute('aria-describedby')!);
    expect(warning?.textContent).toMatch(/^Unsaved data will be lost/);
  });

  it('Esc cancels and never confirms', () => {
    const { onCancel, onConfirm } = renderDialog();
    fireEvent(screen.getByRole('alertdialog'), new Event('cancel', { cancelable: true }));
    expect(onCancel).toHaveBeenCalledOnce();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('Enter on open does not confirm: focus is on Cancel', () => {
    const { onConfirm } = renderDialog();
    fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'Enter' });
    expect(document.activeElement).toBe(cancelButton());
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('Enter on a focused Terminate button is blocked; a click or Space confirms', () => {
    const { onConfirm } = renderDialog();
    terminateButton().focus();
    // fireEvent returns false when the default (button activation) was prevented.
    expect(fireEvent.keyDown(terminateButton(), { key: 'Enter' })).toBe(false);
    expect(onConfirm).not.toHaveBeenCalled();
    expect(fireEvent.keyDown(terminateButton(), { key: ' ' })).toBe(true);
    fireEvent.click(terminateButton());
    expect(onConfirm).toHaveBeenCalledOnce();
  });

  it('Cancel cancels', () => {
    const { onCancel, onConfirm } = renderDialog();
    fireEvent.click(cancelButton());
    expect(onCancel).toHaveBeenCalledOnce();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('a click outside the dialog cancels; a click on its own padding does not', () => {
    const { onCancel } = renderDialog();
    const dialog = screen.getByRole('alertdialog');
    dialog.getBoundingClientRect = () => new DOMRect(380, 200, 440, 300);
    fireEvent.click(dialog, { clientX: 400, clientY: 220 }); // inside, on the padding
    expect(onCancel).not.toHaveBeenCalled();
    fireEvent.click(dialog, { clientX: 100, clientY: 220 }); // on the backdrop
    expect(onCancel).toHaveBeenCalledOnce();
  });

  it('returns focus to the control that opened it when it closes', () => {
    const opener = document.createElement('button');
    document.body.append(opener);
    opener.focus();
    const props = { busy: false, onCancel: vi.fn(), onConfirm: vi.fn() };
    const { rerender } = render(<TerminateDialog target={NODE} {...props} />);
    expect(document.activeElement).toBe(cancelButton());
    rerender(<TerminateDialog target={null} {...props} />);
    expect(document.activeElement).toBe(opener);
    opener.remove();
  });

  it('offers exactly two actions: no "don\'t ask again", no bulk option', () => {
    renderDialog();
    const dialog = screen.getByRole('alertdialog');
    expect(within(dialog).queryByRole('checkbox')).toBeNull();
    expect(within(dialog).getAllByRole('button')).toHaveLength(2);
  });

  it('while terminating: both buttons disabled, progress shown, and it cannot be dismissed', () => {
    const { onCancel, onConfirm } = renderDialog(NODE, true);
    const dialog = screen.getByRole('alertdialog');
    expect(dialog.getAttribute('aria-busy')).toBe('true');
    const terminating = screen.getByRole('button', { name: 'Terminating node.exe…' });
    expect(terminating).toHaveProperty('disabled', true);
    expect(cancelButton()).toHaveProperty('disabled', true);
    expect(screen.getByRole('status').textContent).toBe('Terminating node.exe…');
    // Focus stays inside the dialog rather than falling to the page.
    expect(document.activeElement).toBe(dialog);
    fireEvent(dialog, new Event('cancel', { cancelable: true }));
    dialog.getBoundingClientRect = () => new DOMRect(380, 200, 440, 300);
    fireEvent.click(dialog, { clientX: 100, clientY: 220 });
    fireEvent.click(terminating);
    expect(onCancel).not.toHaveBeenCalled();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('a long program name wraps in the title and is cut only on the button (C7.1)', () => {
    const name = 'Ferrisbridge.Synchronization.ServiceHost.BackgroundWorker.exe';
    renderDialog({ ...NODE, name });
    // The heading may break inside the name instead of widening the dialog past the window.
    expect(screen.getByRole('heading', { name: `Terminate ${name}?` }).className).toContain(
      '[overflow-wrap:anywhere]',
    );
    expect(field('Process').textContent).toBe(name);
    // The button may shrink and truncate its label; its accessible name and title stay whole.
    const button = screen.getByRole('button', { name: `Terminate ${name}` });
    expect(button.className).toContain('min-w-0');
    expect(button.getAttribute('title')).toBe(`Terminate ${name}`);
    expect(within(button).getByText(`Terminate ${name}`).className).toContain('truncate');
  });
});
