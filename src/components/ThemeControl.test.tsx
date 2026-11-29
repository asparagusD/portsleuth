import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import type { ThemeChoice } from '../state/useTheme';
import { ThemeControl } from './ThemeControl';

function Harness() {
  const [value, setValue] = useState<ThemeChoice>('system');
  return <ThemeControl value={value} onChange={setValue} />;
}

const radio = (name: string) => screen.getByRole('radio', { name });

describe('ThemeControl (C8.3)', () => {
  it('is one named radio group with System checked and the only tab stop', () => {
    render(<Harness />);
    expect(screen.getByRole('radiogroup', { name: 'Theme' })).toBeTruthy();
    expect(radio('System theme').getAttribute('aria-checked')).toBe('true');
    expect(radio('System theme').tabIndex).toBe(0);
    expect(radio('Dark theme').tabIndex).toBe(-1);
  });

  it('a click selects; arrows move and select, wrapping around', () => {
    render(<Harness />);
    fireEvent.click(radio('Light theme'));
    expect(radio('Light theme').getAttribute('aria-checked')).toBe('true');
    fireEvent.keyDown(radio('Light theme'), { key: 'ArrowRight' });
    expect(radio('System theme').getAttribute('aria-checked')).toBe('true');
    expect(document.activeElement).toBe(radio('System theme'));
    fireEvent.keyDown(radio('System theme'), { key: 'ArrowLeft' });
    expect(radio('Light theme').getAttribute('aria-checked')).toBe('true');
  });
});
