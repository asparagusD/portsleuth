// Keycap from the handoff's .ps-kbd (F5, Ctrl F, Esc): mono 11 px on the inset ground.
import * as React from 'react';
import { cn } from '../../lib/utils';

function Kbd({ className, ...props }: React.ComponentProps<'kbd'>) {
  return (
    <kbd
      data-slot="kbd"
      className={cn(
        'inline-flex h-[18px] items-center rounded-sm border border-line-strong bg-inset px-[5px] font-mono text-[11px] leading-none whitespace-nowrap text-fg-3',
        className,
      )}
      {...props}
    />
  );
}

export { Kbd };
