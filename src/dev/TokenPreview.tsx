// Dev-only token preview (`npm run dev`, then /?preview=token-preview). main.tsx loads it
// behind import.meta.env.DEV, so builds drop it; tools/check_no_mock.mjs fails if it ships.
// Shows every token and primitive in dark and light side by side, for review against
// docs/design/BRIEF.md and the handoff's Tokens and Components artboards.
import { Copy, RotateCw, Search, TriangleAlert } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Dialog, DialogFooter } from '../components/ui/dialog';
import { iconProps } from '../components/ui/icon';
import { Input } from '../components/ui/input';
import { Kbd } from '../components/ui/kbd';
import { Switch } from '../components/ui/switch';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../components/ui/table';
import { Toast } from '../components/ui/toast';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '../components/ui/tooltip';
import { groupBindings } from '../lib/grouping';
import { scanFixture } from '../lib/mock/fixtures';

const COLOURS = [
  ['bg', 'surface', 'raised', 'inset', 'hover', 'selected'],
  ['border', 'border-strong', 'border-control', 'text', 'text-2', 'text-3'],
  ['accent', 'accent-fg', 'accent-soft', 'scrim'],
  ['ok', 'warn', 'denied', 'error', 'danger'],
];
const TYPE: [string, string, string][] = [
  ['Dialog title', 'text-xl font-semibold', 'Terminate node.exe?'],
  ['Process name', 'text-lg font-semibold', 'node.exe'],
  ['Body, table', 'text-md', 'Listening on all interfaces'],
  ['Secondary', 'text-sm text-fg-2', 'Started by pwsh.exe · runs as dev'],
  ['Label', 'text-[11.5px] font-medium text-fg-3', 'Listening sockets'],
  ['Port (details)', 'num text-2xl font-medium', ':5173'],
  ['Summary value', 'num text-xl font-medium', '31'],
  ['Port (table)', 'num text-md font-medium', '3000'],
  ['PID', 'num text-sm', '18452'],
  ['Path', 'num text-[11.5px] text-fg-2', 'C:\\Program Files\\nodejs\\node.exe'],
];
const STATUS = {
  available: 'ok',
  partial: 'warn',
  permission_denied: 'denied',
  unknown: 'warn',
} as const;
const groups = groupBindings(scanFixture('default').sockets).slice(0, 5);

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 border-t border-line pt-4">
      <h2 className="text-[11.5px] font-medium text-fg-3">{title}</h2>
      {children}
    </section>
  );
}

function Specimen({ theme }: { theme: 'dark' | 'light' }) {
  const [auto, setAuto] = useState(false);
  const [dialog, setDialog] = useState(false);
  const [selected, setSelected] = useState(groups[0]?.key);

  return (
    <div data-theme={theme} className="flex min-w-0 flex-col gap-6 bg-bg p-6 text-fg">
      <h1 className="text-lg font-semibold">{theme === 'dark' ? 'Dark (default)' : 'Light'}</h1>

      <Section title="Colour">
        {COLOURS.map((row) => (
          <div key={row[0]} className="grid grid-cols-6 gap-2">
            {row.map((name) => (
              <div key={name} className="flex flex-col gap-1">
                <div
                  className="h-8 rounded-sm border border-line"
                  style={{ background: `var(--${name})` }}
                />
                <span className="num text-[11px] text-fg-2">{name}</span>
              </div>
            ))}
          </div>
        ))}
      </Section>

      <Section title="Type (Inter for interface, JetBrains Mono for data)">
        {TYPE.map(([role, cls, sample]) => (
          <div key={role} className="grid grid-cols-[120px_1fr] items-baseline gap-3">
            <span className="text-sm text-fg-3">{role}</span>
            <span className={cls}>{sample}</span>
          </div>
        ))}
      </Section>

      <Section title="Spacing, radius, elevation">
        <div className="flex items-end gap-2">
          {[1, 2, 3, 4, 5, 6, 8].map((n) => (
            <div key={n} className="flex flex-col items-center gap-1">
              <div className="bg-primary/40" style={{ width: n * 4, height: n * 4 }} />
              <span className="num text-[11px] text-fg-3">{n * 4}</span>
            </div>
          ))}
        </div>
        <div className="flex gap-3">
          {['rounded-sm', 'rounded-md', 'rounded-lg', 'rounded-xl'].map((r) => (
            <div
              key={r}
              className={`num size-12 border border-line-strong bg-raised p-1 text-[11px] text-fg-3 ${r}`}
            >
              {r.slice(8)}
            </div>
          ))}
          <div className="num rounded-lg border border-line-strong bg-raised p-2 text-[11px] shadow-toast">
            toast
          </div>
          <div className="num rounded-xl border border-line-strong bg-raised p-2 text-[11px] shadow-dialog">
            dialog
          </div>
        </div>
      </Section>

      <Section title="Buttons (Tab through them to see focus)">
        <div className="flex flex-wrap items-center gap-2">
          <Button>
            <RotateCw {...iconProps} /> Refresh <Kbd>F5</Kbd>
          </Button>
          <Button variant="primary">Retry</Button>
          <Button variant="ghost">Clear search and filters</Button>
          <Button variant="danger">Terminate…</Button>
          <Button isDefault>
            Cancel <Kbd>Esc</Kbd>
          </Button>
          <Button disabled>Disabled</Button>
          <Button variant="danger" disabled>
            Terminate…
          </Button>
          <Button size="icon" aria-label="Copy path">
            <Copy {...iconProps} />
          </Button>
        </div>
      </Section>

      <Section title="Controls, badges, keycaps, tooltip">
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-sm text-fg-2">
            <Switch checked={auto} onCheckedChange={setAuto} /> Auto-refresh
            {auto && <span className="num text-[11px] text-fg-3">5 s</span>}
          </label>
          <Badge>Windows</Badge>
          <Badge variant="ok" dot>
            Listening
          </Badge>
          <Badge variant="warn">Partial</Badge>
          <Badge variant="denied">Access denied</Badge>
          <Badge variant="error">Scan failed</Badge>
          <Kbd>Ctrl F</Kbd>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="ghost">Hover for tooltip</Button>
            </TooltipTrigger>
            <TooltipContent className="num">C:\Program Files\nodejs\node.exe</TooltipContent>
          </Tooltip>
        </div>
        <div className="relative w-80">
          <Search
            {...iconProps}
            className="pointer-events-none absolute top-2 left-2.5 text-fg-3"
          />
          <Input className="pl-[30px]" placeholder="Search port, process, PID or address" />
        </div>
      </Section>

      <Section title="Table (fixture rows; click to select)">
        <div className="rounded-md border border-line">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-[76px]">Port</TableHead>
                <TableHead>Address</TableHead>
                <TableHead>Process</TableHead>
                <TableHead className="w-[72px] text-right">PID</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {groups.map((g) => (
                <TableRow
                  key={g.key}
                  tabIndex={0}
                  data-state={g.key === selected ? 'selected' : undefined}
                  onClick={() => setSelected(g.key)}
                >
                  <TableCell className="num font-medium">{g.port}</TableCell>
                  <TableCell className="num text-[11.5px] text-fg-2">
                    {g.addresses.join('  ')}
                  </TableCell>
                  <TableCell>
                    {g.process.processName ?? (
                      <span className="inline-flex items-center gap-2 text-fg-2">
                        Unknown process
                        <Badge variant={STATUS[g.process.metadataStatus]}>Partial</Badge>
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="num text-right text-sm">{g.pid ?? '—'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </Section>

      <Section title="Dialog and toasts">
        <div>
          <Button variant="danger" onClick={() => setDialog(true)}>
            Open terminate dialog
          </Button>
        </div>
        <Dialog
          open={dialog}
          onClose={() => setDialog(false)}
          role="alertdialog"
          title="Terminate node.exe?"
        >
          <div className="flex gap-2.5 rounded-md border border-warn/40 bg-warn/9 px-3 py-2.5 text-sm">
            <TriangleAlert {...iconProps} className="mt-0.5 shrink-0 text-warn" />
            Unsaved data in this process will be lost.
          </div>
          <DialogFooter>
            <Button variant="danger" onClick={() => setDialog(false)}>
              Terminate node.exe
            </Button>
            <Button isDefault data-autofocus onClick={() => setDialog(false)}>
              Cancel <Kbd>Esc</Kbd>
            </Button>
          </DialogFooter>
        </Dialog>
        <Toast tone="ok" title="node.exe terminated" onDismiss={() => {}}>
          PID 18452 has ended. Port 3000 is free.
        </Toast>
        <Toast tone="denied" title="Windows denied access" onDismiss={() => {}}>
          node.exe runs with higher rights than PortSleuth.
        </Toast>
      </Section>
    </div>
  );
}

export default function TokenPreview() {
  return (
    <TooltipProvider>
      <main data-preview="token-preview" className="grid min-h-full grid-cols-2">
        <Specimen theme="dark" />
        <Specimen theme="light" />
      </main>
    </TooltipProvider>
  );
}
