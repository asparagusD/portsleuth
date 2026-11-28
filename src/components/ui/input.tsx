// shadcn/ui input, restyled to the handoff's .ps-input: 30 px, inset ground, control border.
// Focus is the handoff's one exception to the outline ring: accent border plus a 3 px halo.
import * as React from 'react';
import { cn } from '../../lib/utils';

function Input({ className, type = 'text', ...props }: React.ComponentProps<'input'>) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        'h-[30px] w-full min-w-0 rounded-md border border-input bg-muted px-2.5 text-md text-foreground transition-[border-color,box-shadow] placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-45',
        'focus-visible:border-ring focus-visible:shadow-[0_0_0_3px_var(--accent-soft)] focus-visible:outline-none',
        className,
      )}
      {...props}
    />
  );
}

export { Input };
