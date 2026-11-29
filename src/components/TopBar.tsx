// Top bar (SHAPE.md §3.1): mark, name, platform badge, then Auto-refresh and Refresh on the
// right. While a scan runs the button stays focusable but inert (aria-disabled) and shows its
// progress in place, so focus is never lost and the table below stays visible.
import { RotateCw } from 'lucide-react';
import { AppMark } from './AppMark';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { iconProps } from './ui/icon';
import { Kbd } from './ui/kbd';
import { Switch } from './ui/switch';
import { cn } from '../lib/utils';
import type { ThemeChoice } from '../state/useTheme';
import { ThemeControl } from './ThemeControl';

export function TopBar({
  platform,
  autoRefresh,
  onAutoRefreshChange,
  refreshing,
  onRefresh,
  theme,
  onThemeChange,
}: {
  theme: ThemeChoice;
  onThemeChange: (theme: ThemeChoice) => void;
  platform: string | null;
  autoRefresh: boolean;
  onAutoRefreshChange: (on: boolean) => void;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  return (
    // The divider is an inset line rather than a border, so all 44 px are content and centred
    // controls land on whole pixels (critique: y 7.5 and 12.5, blurry at 125%). 16 px left edge
    // like the strip, toolbar, table and status bar (D2, critique round 1 #10).
    <header className="flex h-11 shrink-0 items-center gap-2.5 bg-surface pr-2.5 pl-4 shadow-[inset_0_-1px_0_var(--border)]">
      <AppMark />
      <h1 className="font-semibold tracking-[0.01em]">PortSleuth</h1>
      {platform && <Badge>{platform}</Badge>}
      <span className="flex-1" />
      <ThemeControl value={theme} onChange={onThemeChange} />
      <div className="flex h-7 items-center gap-2 px-1.5 text-sm text-fg-2">
        <label className="flex items-center gap-2">
          <Switch checked={autoRefresh} onCheckedChange={onAutoRefreshChange} />
          Auto-refresh
        </label>
        {autoRefresh && <span className="num text-[11px] text-fg-3">5 s</span>}
      </div>
      {/* The keycap is visual; assistive tech gets the shortcut from aria-keyshortcuts, so the
          button's name stays "Refresh". */}
      <Button
        aria-keyshortcuts="F5"
        aria-busy={refreshing}
        aria-disabled={refreshing}
        onClick={() => {
          if (!refreshing) onRefresh();
        }}
        className={cn(refreshing && 'cursor-default text-fg-2 hover:bg-secondary')}
      >
        <RotateCw {...iconProps} className={cn(refreshing && 'animate-pulse text-primary')} />
        Refresh
        <Kbd aria-hidden="true">F5</Kbd>
      </Button>
    </header>
  );
}
