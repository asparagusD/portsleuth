import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Toolbar } from './Toolbar';

function setup(props: Partial<Parameters<typeof Toolbar>[0]> = {}) {
  const handlers = { onQueryChange: vi.fn(), onFilterChange: vi.fn(), onClear: vi.fn() };
  render(
    <Toolbar
      query=""
      filter="all"
      counts={{ all: 6, common: 4, unknown: 2 }}
      label="6 ports"
      {...handlers}
      {...props}
    />,
  );
  return handlers;
}

const search = () => screen.getByRole('searchbox', { name: 'Search ports' });

describe('Toolbar', () => {
  it('has the Resolution 7 placeholder and a Ctrl F keycap while empty', () => {
    setup();
    expect(search().getAttribute('placeholder')).toBe('Search port, process, PID or address');
    // A narrow search ends the placeholder with "…", not a cut word (C8.4a).
    expect(search().className).toContain('text-ellipsis');
    expect(search().getAttribute('aria-keyshortcuts')).toBe('Control+F');
    expect(screen.getByText('Ctrl F')).toBeTruthy();
  });

  it('reports typing and shows Esc once filled', () => {
    const { onQueryChange } = setup({ query: 'node' });
    expect(screen.getByText('Esc')).toBeTruthy();
    fireEvent.change(search(), { target: { value: 'node.exe' } });
    expect(onQueryChange).toHaveBeenLastCalledWith('node.exe');
  });

  it('shows the quick filters as pressed/unpressed buttons with counts', () => {
    const { onFilterChange } = setup({ filter: 'common' });
    const all = screen.getByRole('button', { name: /All/ });
    const common = screen.getByRole('button', { name: /Common dev ports/ });
    const unknown = screen.getByRole('button', { name: /Unknown process/ });
    expect(all.getAttribute('aria-pressed')).toBe('false');
    expect(common.getAttribute('aria-pressed')).toBe('true');
    expect(common.textContent).toContain('4');
    expect(unknown.textContent).toContain('2');
    expect(screen.getByRole('group', { name: 'Quick filters' })).toBeTruthy();
    fireEvent.click(unknown);
    expect(onFilterChange).toHaveBeenLastCalledWith('unknown');
  });

  it('Esc in the search clears search and filter when either is set', () => {
    const { onClear } = setup({ query: 'node' });
    fireEvent.keyDown(search(), { key: 'Escape' });
    expect(onClear).toHaveBeenCalledTimes(1);
  });

  it('Esc does nothing when search and filter are already clear', () => {
    const { onClear } = setup();
    fireEvent.keyDown(search(), { key: 'Escape' });
    expect(onClear).not.toHaveBeenCalled();
  });

  it('shows the count label', () => {
    setup({ label: '2 of 6 ports' });
    expect(screen.getByText('2 of 6 ports')).toBeTruthy();
  });

  it('never calls anything a dev server', () => {
    setup();
    expect(document.body.textContent).not.toMatch(/dev server/i);
  });

  it('shows no counts before any scan has succeeded, rather than zeros', () => {
    setup({ counts: null, label: '' });
    const all = screen.getByRole('button', { name: 'All' });
    expect(all.textContent).toBe('All');
  });
});
