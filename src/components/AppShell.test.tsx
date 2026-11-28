import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AppShell } from './AppShell';

describe('AppShell', () => {
  it('renders the details slot only when given content', () => {
    const { rerender } = render(
      <AppShell topBar={<header />} main={<p>main</p>} details={null} statusBar={<footer />} />,
    );
    expect(screen.queryByRole('complementary')).toBeNull();

    rerender(
      <AppShell
        topBar={<header />}
        main={<p>main</p>}
        details={<p>port 3000</p>}
        statusBar={<footer />}
      />,
    );
    expect(screen.getByRole('complementary', { name: 'Port details' }).textContent).toBe(
      'port 3000',
    );
  });
});
