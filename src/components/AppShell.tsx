// Window layout (SHAPE.md §3): top bar, then the main column beside an optional details
// panel, then the status bar. The panel slot renders only when something is selected; the
// dialog slot holds the terminate confirmation, which draws in the top layer over everything.
import type { ReactNode } from 'react';

export function AppShell({
  topBar,
  main,
  details,
  statusBar,
  dialog = null,
}: {
  topBar: ReactNode;
  main: ReactNode;
  details: ReactNode | null;
  statusBar: ReactNode;
  dialog?: ReactNode;
}) {
  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-bg">
      {topBar}
      <div className="flex min-h-0 flex-1">
        <main className="flex min-w-0 flex-1 flex-col">{main}</main>
        {details && (
          <aside
            aria-label="Port details"
            className="flex w-[312px] shrink-0 flex-col border-l border-line bg-surface min-[1200px]:w-[360px]"
          >
            {details}
          </aside>
        )}
      </div>
      {statusBar}
      {dialog}
    </div>
  );
}
