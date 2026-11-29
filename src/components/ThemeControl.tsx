// Theme control (C8.3) in the top bar: System, Dark, Light as one compact segmented radio group
// (icon buttons named for screen readers, with a tooltip). One tab stop; ← / → move and select,
// as the ARIA radio-group pattern expects.
import { Monitor, Moon, Sun, type LucideIcon } from 'lucide-react';
import { useRef, type KeyboardEvent } from 'react';
import type { ThemeChoice } from '../state/useTheme';
import { cn } from '../lib/utils';
import { iconProps } from './ui/icon';

const OPTIONS: { value: ThemeChoice; label: string; Icon: LucideIcon }[] = [
  { value: 'system', label: 'System theme', Icon: Monitor },
  { value: 'dark', label: 'Dark theme', Icon: Moon },
  { value: 'light', label: 'Light theme', Icon: Sun },
];

export function ThemeControl({
  value,
  onChange,
}: {
  value: ThemeChoice;
  onChange: (value: ThemeChoice) => void;
}) {
  const group = useRef<HTMLDivElement>(null);

  function onKeyDown(e: KeyboardEvent<HTMLButtonElement>, index: number) {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (step === undefined) return;
    e.preventDefault();
    const next = (index + step + OPTIONS.length) % OPTIONS.length;
    onChange(OPTIONS[next]!.value);
    group.current?.querySelectorAll<HTMLButtonElement>('[role="radio"]')[next]?.focus();
  }

  return (
    <div
      ref={group}
      role="radiogroup"
      aria-label="Theme"
      className="flex h-7 items-center gap-0.5 rounded-md border border-line p-0.5"
    >
      {OPTIONS.map(({ value: option, label, Icon }, i) => {
        const checked = option === value;
        return (
          <button
            key={option}
            type="button"
            role="radio"
            aria-checked={checked}
            aria-label={label}
            title={label}
            tabIndex={checked ? 0 : -1}
            onClick={() => onChange(option)}
            onKeyDown={(e) => onKeyDown(e, i)}
            className={cn(
              'grid size-[22px] place-items-center rounded-sm text-fg-3 transition-colors hover:bg-hover hover:text-fg',
              checked && 'bg-accent-soft text-primary hover:bg-accent-soft hover:text-primary',
            )}
          >
            <Icon {...iconProps} />
          </button>
        );
      })}
    </div>
  );
}
