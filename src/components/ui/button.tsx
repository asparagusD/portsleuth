// shadcn/ui button, restyled to the handoff's .ps-btn: 28 px controls, four variants. Colours
// come only from the mapped theme names; the base layer draws the focus ring.
import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../../lib/utils';

const buttonVariants = cva(
  'inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-md border text-sm font-medium whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-45 [&_svg]:pointer-events-none [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default:
          'border-input bg-secondary text-secondary-foreground hover:bg-accent disabled:bg-transparent',
        primary:
          'border-transparent bg-primary text-primary-foreground hover:bg-[color-mix(in_oklch,var(--accent)_88%,var(--text))] disabled:hover:bg-primary',
        ghost:
          'border-transparent bg-transparent text-fg-2 hover:bg-accent hover:text-accent-foreground',
        danger:
          'border-destructive bg-transparent text-destructive hover:bg-destructive/14 focus-visible:outline-destructive disabled:hover:bg-transparent',
      },
      size: {
        default: 'h-7 px-2.5',
        icon: 'size-7 text-fg-2 hover:text-fg',
      },
      // The dialog's safe default (Cancel): an accent ring that shows which button Enter hits.
      isDefault: {
        true: 'border-primary ring-1 ring-primary',
        false: '',
      },
    },
    defaultVariants: { variant: 'default', size: 'default', isDefault: false },
  },
);

function Button({
  className,
  variant,
  size,
  isDefault,
  asChild = false,
  type = 'button',
  ...props
}: React.ComponentProps<'button'> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
  }) {
  const Comp = asChild ? Slot : 'button';
  return (
    <Comp
      data-slot="button"
      type={asChild ? undefined : type}
      className={cn(buttonVariants({ variant, size, isDefault }), className)}
      {...props}
    />
  );
}

export { Button, buttonVariants };
