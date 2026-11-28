// shadcn/ui badge, restyled to the handoff's .ps-badge (platform) and .ps-tag (status). Status
// variants are the only place status colours appear: a 14% tint of the colour, text in full.
import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../../lib/utils';

const badgeVariants = cva(
  'inline-flex h-[18px] w-fit shrink-0 items-center gap-[5px] rounded-sm px-1.5 text-xs font-medium whitespace-nowrap',
  {
    variants: {
      variant: {
        outline: 'border border-line-strong text-fg-2',
        ok: 'bg-ok/14 text-ok',
        warn: 'bg-warn/14 text-warn',
        denied: 'bg-denied/14 text-denied',
        error: 'bg-error/14 text-error',
      },
    },
    defaultVariants: { variant: 'outline' },
  },
);

function Badge({
  className,
  variant,
  dot = false,
  children,
  ...props
}: React.ComponentProps<'span'> & VariantProps<typeof badgeVariants> & { dot?: boolean }) {
  return (
    <span data-slot="badge" className={cn(badgeVariants({ variant }), className)} {...props}>
      {dot && <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}

export { Badge, badgeVariants };
