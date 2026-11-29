// The collapsed "Details" under an error (C7.1): the raw OS text or code, for a bug report or a
// search, never the only explanation. A native <details>, so it opens with Enter or Space and
// screen readers announce it as expanded or collapsed with no script.
import { ChevronRight } from 'lucide-react';
import { cn } from '../../lib/utils';
import { iconProps } from './icon';

export function ErrorDetails({ detail, className }: { detail: string; className?: string }) {
  return (
    <details className={cn('group text-left', className)}>
      <summary className="inline-flex cursor-default list-none items-center gap-1 rounded-sm text-xs text-fg-3 select-none hover:text-fg-2 [&::-webkit-details-marker]:hidden">
        <ChevronRight
          {...iconProps}
          size={12}
          className="transition-transform duration-150 ease-out group-open:rotate-90"
        />
        Details
      </summary>
      <pre className="num mt-1.5 rounded-sm border border-line bg-inset px-2 py-1.5 text-[11.5px] leading-4 whitespace-pre-wrap [overflow-wrap:anywhere] text-fg-2 select-text">
        {detail}
      </pre>
    </details>
  );
}
