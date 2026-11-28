// One toast, styled to the handoff's .ps-toast, in place of shadcn's sonner (which injects its
// CSS as a <style> tag the production CSP blocks; C3.2 decision). Presentational only: the
// queue, timing and live region arrive with the terminate flow in C6.
import { X } from 'lucide-react';
import * as React from 'react';
import { cn } from '../../lib/utils';
import { Button } from './button';
import { iconProps } from './icon';

const toneDot = {
  ok: 'bg-ok',
  info: 'bg-primary',
  warn: 'bg-warn',
  denied: 'bg-denied',
} as const;

type ToastProps = Omit<React.ComponentProps<'div'>, 'title'> & {
  tone: keyof typeof toneDot;
  title: React.ReactNode;
  onDismiss?: () => void;
};

function Toast({ tone, title, onDismiss, className, children, ...props }: ToastProps) {
  return (
    <div
      data-slot="toast"
      data-tone={tone}
      className={cn(
        'flex w-[340px] animate-enter items-start gap-2.5 rounded-lg border border-line-strong bg-raised pt-2.5 pr-2 pb-3 pl-3 shadow-toast',
        className,
      )}
      {...props}
    >
      <span aria-hidden="true" className={cn('mt-2 size-2 shrink-0 rounded-full', toneDot[tone])} />
      <div className="min-w-0 flex-1 pt-0.5">
        <p className="font-semibold">{title}</p>
        {children && <p className="text-sm text-pretty text-fg-2">{children}</p>}
      </div>
      {onDismiss && (
        <Button variant="ghost" size="icon" aria-label="Dismiss" onClick={onDismiss}>
          <X {...iconProps} />
        </Button>
      )}
    </div>
  );
}

export { Toast };
