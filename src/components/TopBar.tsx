// Top bar (SHAPE.md §3.1): mark, name, platform badge, then Auto-refresh and Refresh on the
// right. Static in C3.3: the switch and button render but do nothing until C4.4.
import { RotateCw } from 'lucide-react';
import { AppMark } from './AppMark';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { iconProps } from './ui/icon';
import { Kbd } from './ui/kbd';
import { Switch } from './ui/switch';

export function TopBar({ platform }: { platform: string | null }) {
  return (
    <header className="flex h-11 shrink-0 items-center gap-2.5 border-b border-line bg-surface pr-2.5 pl-3.5">
      <AppMark />
      <h1 className="font-semibold tracking-[0.01em]">PortSleuth</h1>
      {platform && <Badge>{platform}</Badge>}
      <span className="flex-1" />
      <label className="flex h-7 items-center gap-2 rounded-md px-1.5 text-sm text-fg-2">
        <Switch checked={false} />
        Auto-refresh
      </label>
      {/* The keycap is visual; assistive tech gets the shortcut from aria-keyshortcuts, so the
          button's name stays "Refresh". */}
      <Button aria-keyshortcuts="F5">
        <RotateCw {...iconProps} />
        Refresh
        <Kbd aria-hidden="true">F5</Kbd>
      </Button>
    </header>
  );
}
