import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { ToastItem } from '../state/useToasts';
import { Toaster } from './Toaster';

const TOASTS: ToastItem[] = [
  { id: 3, tone: 'denied', title: 'Permission denied', body: 'Windows denied access.' },
  { id: 2, tone: 'warn', title: 'Terminate cancelled', body: 'PID 1 changed.' },
];

function Harness({ onFocusLost }: { onFocusLost: () => void }) {
  const [toasts, setToasts] = useState(TOASTS);
  return (
    <Toaster
      toasts={toasts}
      besidePanel={false}
      onDismiss={(id) => setToasts((all) => all.filter((t) => t.id !== id))}
      onFocusLost={onFocusLost}
    />
  );
}

const dismissButtons = () => screen.getAllByRole('button', { name: 'Dismiss' });

describe('Toaster', () => {
  it('moves focus to the next toast when the focused one is dismissed (C7.2)', () => {
    const onFocusLost = vi.fn();
    render(<Harness onFocusLost={onFocusLost} />);
    const [first] = dismissButtons();
    first!.focus();
    fireEvent.click(first!);
    expect(dismissButtons()).toHaveLength(1);
    expect(document.activeElement).toBe(dismissButtons()[0]);
    expect(onFocusLost).not.toHaveBeenCalled();
  });

  it('hands focus back to the app when the last focused toast goes', () => {
    const onFocusLost = vi.fn();
    render(<Harness onFocusLost={onFocusLost} />);
    fireEvent.click(dismissButtons()[0]!);
    const [last] = dismissButtons();
    last!.focus();
    fireEvent.click(last!);
    expect(screen.queryAllByRole('button', { name: 'Dismiss' })).toHaveLength(0);
    expect(onFocusLost).toHaveBeenCalledOnce();
  });

  it('leaves focus alone when a toast without focus goes away', () => {
    const onFocusLost = vi.fn();
    render(
      <>
        <button type="button">Elsewhere</button>
        <Harness onFocusLost={onFocusLost} />
      </>,
    );
    const elsewhere = screen.getByRole('button', { name: 'Elsewhere' });
    elsewhere.focus();
    fireEvent.click(dismissButtons()[0]!);
    expect(document.activeElement).toBe(elsewhere);
    expect(onFocusLost).not.toHaveBeenCalled();
  });
});
