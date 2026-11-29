import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { groupBindings } from '../lib/grouping';
import { scanFixture } from '../lib/mock/fixtures';
import { PortTable } from './PortTable';

const GROUPS = groupBindings(scanFixture('default').sockets);

function setup(selectedKey: string | null = null) {
  const onSelect = vi.fn();
  const onOpen = vi.fn();
  const view = render(
    <PortTable groups={GROUPS} selectedKey={selectedKey} onSelect={onSelect} onOpen={onOpen} />,
  );
  return { ...view, onSelect, onOpen };
}

function bodyRows() {
  const [, body] = screen.getAllByRole('rowgroup');
  return within(body!).getAllByRole('row');
}

function portsInOrder() {
  return bodyRows().map((r) => within(r).getAllByRole('gridcell')[0]!.textContent);
}

describe('PortTable', () => {
  it('renders one row per binding group, in port order, with address chips', () => {
    setup();
    expect(screen.getByRole('grid', { name: 'Listening ports' })).toBeTruthy();
    expect(portsInOrder()).toEqual(['445', '3000', '5173', '5432', '8080', '9229']);
    const row3000 = bodyRows()[1]!;
    expect(within(row3000).getByText('0.0.0.0')).toBeTruthy();
    expect(within(row3000).getByText('::')).toBeTruthy();
    expect(within(row3000).getByText('node.exe')).toBeTruthy();
    expect(within(row3000).getByText('18452')).toBeTruthy();
    expect(within(row3000).getByText('MOCKHOST\\dev')).toBeTruthy();
    // Ports, PIDs and addresses use the mono data type.
    expect(within(row3000).getByText('3000').className).toContain('num');
    // Numeric columns are right-aligned, so digits line up by place value (C8.2a).
    expect(within(row3000).getByText('3000').className).toContain('text-right');
    expect(
      screen.getByRole('button', { name: 'Port' }).closest('[role=columnheader]')!.className,
    ).toContain('justify-end');
    expect(within(row3000).getByText('18452').className).toContain('num');
    expect(within(row3000).getByText('::').className).toContain('num');
  });

  it('labels unknown processes, says why, and never leaves a cell blank', () => {
    setup();
    const denied = bodyRows()[3]!; // 5432: PID known, access denied
    const label = within(denied).getByText('Unknown process');
    expect(label.getAttribute('title')).toMatch(/did not let PortSleuth read this process/);
    // A calm neutral tag, not a warning colour (critique round 2, PRODUCT.md principle 4).
    const partial = within(denied).getByText('Partial');
    expect(partial.className).toContain('border-line-strong');
    expect(partial.className).not.toContain('text-warn');
    expect(within(denied).getByText('Unavailable')).toBeTruthy(); // user
    const noPid = bodyRows()[5]!; // 9229: no owning PID reported
    expect(within(noPid).getByText('Unknown process').getAttribute('title')).toMatch(
      /did not report which process/,
    );
    expect(within(noPid).getAllByText('Unavailable')).toHaveLength(2); // PID and user
    expect(noPid.getAttribute('aria-label')).toMatch(/Port 9229, Unknown process/);
    for (const row of bodyRows())
      for (const cell of within(row).getAllByRole('gridcell').slice(0, 5))
        expect(cell.textContent?.trim()).not.toBe('');
  });

  it('never calls a row a dev server', () => {
    const { container } = setup();
    expect(container.textContent).not.toMatch(/dev server/i);
  });

  it('sorts by a header click, flips on a second click, and reports aria-sort', () => {
    setup();
    const portHead = screen.getByRole('columnheader', { name: /Port/ });
    expect(portHead.getAttribute('aria-sort')).toBe('ascending');
    fireEvent.click(within(portHead).getByRole('button'));
    expect(portHead.getAttribute('aria-sort')).toBe('descending');
    expect(portsInOrder()).toEqual(['9229', '8080', '5432', '5173', '3000', '445']);

    const pidHead = screen.getByRole('columnheader', { name: /PID/ });
    fireEvent.click(within(pidHead).getByRole('button'));
    expect(pidHead.getAttribute('aria-sort')).toBe('ascending');
    expect(portHead.getAttribute('aria-sort')).toBeNull();
    expect(portsInOrder()).toEqual(['445', '5432', '8080', '3000', '5173', '9229']);
  });

  it('moves the selection with arrows, Home and End, and opens with Enter', () => {
    const { onSelect, onOpen, rerender } = setup();
    const rows = bodyRows();
    // One tab stop: the first row until something is selected.
    expect(rows.map((r) => r.tabIndex)).toEqual([0, -1, -1, -1, -1, -1]);

    fireEvent.keyDown(rows[0]!, { key: 'ArrowDown' });
    expect(onSelect).toHaveBeenLastCalledWith(GROUPS[1]!.key);
    expect(document.activeElement).toBe(rows[1]);

    rerender(
      <PortTable
        groups={GROUPS}
        selectedKey={GROUPS[1]!.key}
        onSelect={onSelect}
        onOpen={onOpen}
      />,
    );
    expect(bodyRows()[1]!.getAttribute('aria-selected')).toBe('true');
    expect(bodyRows().map((r) => r.tabIndex)).toEqual([-1, 0, -1, -1, -1, -1]);

    fireEvent.keyDown(bodyRows()[1]!, { key: 'End' });
    expect(onSelect).toHaveBeenLastCalledWith(GROUPS[5]!.key);
    expect(document.activeElement).toBe(bodyRows()[5]);
    fireEvent.keyDown(bodyRows()[5]!, { key: 'ArrowDown' }); // stays on the last row
    expect(onSelect).toHaveBeenLastCalledWith(GROUPS[5]!.key);
    fireEvent.keyDown(bodyRows()[5]!, { key: 'Home' });
    expect(onSelect).toHaveBeenLastCalledWith(GROUPS[0]!.key);
    fireEvent.keyDown(bodyRows()[0]!, { key: 'ArrowUp' }); // stays on the first row
    expect(onSelect).toHaveBeenLastCalledWith(GROUPS[0]!.key);

    fireEvent.keyDown(bodyRows()[0]!, { key: 'Enter' });
    expect(onOpen).toHaveBeenLastCalledWith(GROUPS[0]!.key);
  });

  it('selects and opens a row on click', () => {
    const { onSelect, onOpen } = setup();
    fireEvent.click(bodyRows()[2]!);
    expect(onSelect).toHaveBeenLastCalledWith(GROUPS[2]!.key);
    expect(onOpen).toHaveBeenLastCalledWith(GROUPS[2]!.key);
  });

  it('shows at most four address chips, then +N with the rest in a title', () => {
    const many = groupBindings(
      ['0.0.0.0', '::', '127.0.0.1', '::1', '192.168.1.20', '10.0.0.5'].map((localAddress) => ({
        ...scanFixture('default').sockets[0]!,
        localAddress,
      })),
    );
    render(<PortTable groups={many} selectedKey={null} onSelect={() => {}} onOpen={() => {}} />);
    const more = screen.getByText('+2');
    expect(more.getAttribute('title')).toBe('192.168.1.20, 10.0.0.5');
    expect(screen.queryByText('192.168.1.20')).toBeNull();
    // C7.1: the chips clip inside their own box, so "+N" is never clipped with them, and the
    // whole cell lists every address on hover.
    expect(more.parentElement!.className).not.toContain('overflow-hidden');
    expect(screen.getByText('0.0.0.0').parentElement!.className).toContain('overflow-hidden');
    expect(more.parentElement!.getAttribute('title')).toBe(
      '0.0.0.0, ::, 127.0.0.1, ::1, 192.168.1.20, 10.0.0.5',
    );
  });

  it('hides a chip that would be cut and counts it in +N (critique round 2)', () => {
    // jsdom has no layout: each chip is 60 px wide and the cell 140 px, so two chips fit only
    // without "+N" (60 + 4 + 60 = 124) and one fits with it (60 + 4 + 34 = 98).
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(private cb: () => void) {}
        observe() {
          this.cb();
        }
        disconnect() {}
      },
    );
    const width = vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(60);
    const cell = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(140);
    try {
      const two = groupBindings(
        ['192.168.0.10', '192.168.0.11', '10.0.0.5'].map((localAddress) => ({
          ...scanFixture('default').sockets[0]!,
          localAddress,
        })),
      );
      render(<PortTable groups={two} selectedKey={null} onSelect={() => {}} onOpen={() => {}} />);
      expect(screen.getByText('+2').getAttribute('title')).toBe('192.168.0.11, 10.0.0.5');
      const hidden = screen.getByText('192.168.0.11');
      expect(hidden.className).toContain('invisible');
      expect(hidden.getAttribute('aria-hidden')).toBe('true');
      expect(screen.getByText('192.168.0.10').className).not.toContain('invisible');
    } finally {
      width.mockRestore();
      cell.mockRestore();
      vi.unstubAllGlobals();
    }
  });
});
