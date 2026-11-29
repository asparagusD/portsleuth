// Details panel (SPEC §5.4, handoff .ps-details): the open binding group's port and bindings at
// once, then the process as get_process_details reads it now. A missing field says
// "Unavailable" (with the reason when known) and the Limitations list explains each one in
// full; nothing is guessed. A process that has exited and a port gone from the latest scan
// each get a plain notice. Terminate… opens the confirmation, or stays inert with the reason.
import { Check, Copy, X } from 'lucide-react';
import { Fragment, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { bindingScope, formatStarted, groupLimitations } from '../lib/details';
import { describeError } from '../lib/errors';
import type { BindingGroup } from '../lib/grouping';
import type { MetadataStatus, ProcessDetails, TerminationTier } from '../lib/types';
import { cn } from '../lib/utils';
import { useProcessDetails } from '../state/useProcessDetails';
import { unknownReason } from './PortTable';
import { useNow } from './SummaryStrip';
import { ScanButton } from './TableStates';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { ErrorDetails } from './ui/error-details';
import { iconProps } from './ui/icon';

const KERNEL_PID = 4;

/** The inert hint per backend tier; null where Terminate… opens the confirmation. */
const TIER_HINT: Record<TerminationTier, string | null> = {
  allowed: null,
  caution: null,
  protected: 'Protected Windows process. PortSleuth never ends it.',
  portsleuth_process: 'PortSleuth started this process, so it never ends it.',
  more_privileged:
    "Runs with higher privileges than PortSleuth (for example as administrator), so PortSleuth won't terminate it.",
  privilege_unknown:
    "Can't confirm this process runs without higher privileges, so PortSleuth won't terminate it.",
  unverifiable: "Can't verify this process's identity, so PortSleuth won't terminate it.",
};
const COPIED_MS = 1500;

const METADATA: Record<MetadataStatus, ReactNode> = {
  available: <Badge variant="ok">Complete</Badge>,
  partial: <Badge variant="warn">Partial</Badge>,
  permission_denied: <Badge variant="warn">Partial · access denied</Badge>,
  unknown: <Badge>Unknown</Badge>,
};

/**
 * Long values (IPv6 addresses, dotted process names, DOMAIN\user) get break opportunities right
 * after their separators, so a narrow panel wraps between groups ("fe80::a4c3:1bff:" then
 * "fe2e:9d17") instead of inside one. `overflow-wrap: anywhere` stays as the fallback.
 */
function breakable(text: string): ReactNode {
  const parts = text.split(/(?<=[.:\\])/);
  return parts.length === 1
    ? text
    : parts.map((part, i) => (
        <Fragment key={i}>
          {part}
          {i < parts.length - 1 && <wbr />}
        </Fragment>
      ));
}

/** The label role (DESIGN.md rule 1), on the line height of the value beside it. */
const DT = 'text-[11.5px] leading-5 font-medium text-fg-3';

function Missing({ text = 'Unavailable' }: { text?: string }) {
  return <span className="text-fg-3">{text}</span>;
}

function Section({ label, children }: { label: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <section className="flex flex-col gap-1.5">
      <h3 id={id} className="text-[11.5px] leading-4 font-medium text-fg-3">
        {label}
      </h3>
      {children(id)}
    </section>
  );
}

/** A calm, bordered notice at the top of the panel: a state, not an error. */
function Notice({
  label,
  title,
  children,
  action,
}: {
  label: string;
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <section
      aria-label={label}
      className="flex flex-col items-start gap-2 rounded-md border border-line-strong bg-inset px-3 py-2.5 text-[12.5px] leading-[18px]"
    >
      <p>
        <strong className="font-semibold">{title}</strong> {children}
      </p>
      {action}
    </section>
  );
}

/**
 * Same PID, but a different process than the scan saw: Windows reused the PID. A process's
 * start time and path never change, so a mismatch in either (when both sides were read) means
 * the fresh details describe another program, which must not be shown as the port's owner.
 */
function pidReused(scanned: BindingGroup['process'], fresh: ProcessDetails): boolean {
  const differs = (a: string | null, b: string | null, fold = false) =>
    a !== null && b !== null && (fold ? a.toLowerCase() !== b.toLowerCase() : a !== b);
  return (
    differs(scanned.startTime, fresh.startTime) ||
    differs(scanned.executablePath, fresh.executablePath, true)
  );
}

function SkeletonLine({ className }: { className?: string }) {
  return <span className={cn('block h-2.5 animate-pulse rounded-sm bg-fg/11', className)} />;
}

function CopyPath({ path }: { path: string | null }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  async function copy() {
    if (path === null) return;
    try {
      await navigator.clipboard.writeText(path);
      setState('copied');
    } catch {
      setState('failed');
    }
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setState('idle'), COPIED_MS);
  }

  const label = { idle: 'Copy path', copied: 'Copied', failed: 'Copy failed' }[state];
  return (
    <Button
      variant="ghost"
      aria-label={label}
      disabled={path === null}
      onClick={() => void copy()}
      className="px-2"
    >
      {state === 'copied' ? <Check {...iconProps} /> : <Copy {...iconProps} />}
      {{ idle: 'Copy', copied: 'Copied', failed: 'Failed' }[state]}
    </Button>
  );
}

export function DetailsPanel({
  group,
  refreshKey,
  gone,
  busy,
  onRefresh,
  onClose,
  onTerminate,
  now: fixedNow,
}: {
  group: BindingGroup;
  /** Changes with each scan, so the details are read again. */
  refreshKey: string | null;
  /** The group is not in the latest scan: keep the last data and stop asking. */
  gone: boolean;
  /** A scan is running (the not-running notice's Refresh is inert meanwhile). */
  busy: boolean;
  onRefresh: () => void;
  onClose: () => void;
  /** Opens the terminate confirmation; `caution` adds the service-process warning. */
  onTerminate: (caution: boolean) => void;
  /** Fixed clock for the start time's relative age (tests); otherwise a minute clock. */
  now?: number;
}) {
  const clock = useNow(60_000);
  const now = fixedNow ?? clock;
  const state = useProcessDetails(group.pid, refreshKey, gone);
  const notRunning = !gone && state.status === 'error' && state.error.kind === 'process_not_found';
  const reused = !gone && state.status === 'ready' && pidReused(group.process, state.details);
  // Any other failure to read the details: said once above the scan's own values.
  const readError =
    state.status === 'error' && !notRunning && !gone ? describeError(state.error, 'details') : null;
  // Fresh details are shown only when they describe the process the scan found.
  const fresh = state.status === 'ready' && !reused ? state.details : null;
  const loading = state.status === 'loading';
  // The live answer wins for every field; until then (or if it fails) the scan's own values.
  const p = fresh ?? group.process;
  const limitations =
    fresh !== null
      ? groupLimitations(fresh.limitations)
      : state.status === 'none'
        ? [unknownReason(group)]
        : [];
  const denied = p.metadataStatus === 'permission_denied';
  // The path, user and start time are read through a process handle, so only they can be
  // "access denied" (details.rs limitations).
  const missingHandleField = denied ? 'Unavailable · access denied' : 'Unavailable';
  const started = p.startTime === null ? null : formatStarted(p.startTime, now);
  // Why Terminate… is inert, or null when it opens the confirmation. The backend re-checks
  // everything; this only avoids offering what it would refuse (Resolution 6 hints). Once the
  // details arrive, their tier (the guard's own rules) decides; until then, the scan's data.
  const unverifiable = denied
    ? "Windows won't let PortSleuth read this process, so PortSleuth won't terminate it."
    : "Can't verify this process's identity, so PortSleuth won't terminate it.";
  const blocked = gone
    ? 'This port is no longer listening. Refresh to see what holds it now.'
    : notRunning || reused
      ? 'This process is no longer running.'
      : group.pid === 0 || group.pid === KERNEL_PID
        ? TIER_HINT.protected
        : fresh !== null
          ? fresh.termination === 'unverifiable'
            ? unverifiable
            : TIER_HINT[fresh.termination]
          : group.process.processIdentity === null
            ? unverifiable
            : null;
  const hintId = useId();

  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col">
        <header className="flex shrink-0 items-start gap-2.5 border-b border-line py-3.5 pr-2.5 pl-4">
          <div className="min-w-0 flex-1">
            <h2 className="num text-[20px] leading-7 font-medium">{group.port}</h2>
            <p className="mt-0.5 flex items-center gap-2 text-xs text-fg-2">
              {/* The scan's "Listening" is no longer true once the port or process is gone. */}
              {gone ? (
                <Badge>Not listening</Badge>
              ) : notRunning || reused ? (
                <Badge>Not running</Badge>
              ) : (
                <Badge variant="ok" dot>
                  Listening
                </Badge>
              )}
              TCP
            </p>
          </div>
          <Button variant="ghost" size="icon" aria-label="Close details" onClick={onClose}>
            <X {...iconProps} />
          </Button>
        </header>

        {/* Focusable, so the keyboard can scroll a long panel even when it holds no enabled
            control (no readable path: Copy is disabled). axe in the real window, C7.2. */}
        <div
          role="region"
          aria-label="Port and process information"
          tabIndex={0}
          className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pt-3.5 pb-4 focus-visible:-outline-offset-2"
        >
          {gone && (
            <Notice label="Port no longer listening" title="This port is no longer listening.">
              It was not in the latest scan; the details below are from when it was last seen.
            </Notice>
          )}
          {notRunning && (
            <Notice
              label="Process not running"
              title="This process is no longer running."
              action={
                <ScanButton busy={busy} onClick={onRefresh}>
                  Refresh
                </ScanButton>
              }
            >
              Windows has no process with PID <span className="num">{group.pid}</span> now. Refresh
              to update the list.
            </Notice>
          )}
          {reused && (
            <Notice
              label="PID reused"
              title={`PID ${group.pid} now belongs to a different process.`}
              action={
                <ScanButton busy={busy} onClick={onRefresh}>
                  Refresh
                </ScanButton>
              }
            >
              The process from the scan has exited and Windows gave its PID to another program.
              Refresh to update the list.
            </Notice>
          )}
          <Section label="Bindings">
            {(id) => (
              // Subgrid rows share one chip column, so the scope labels line up.
              <ul
                aria-labelledby={id}
                className="grid grid-cols-[minmax(0,max-content)_minmax(7.5rem,1fr)] gap-x-2 gap-y-1"
              >
                {group.addresses.map((a) => (
                  <li
                    key={a}
                    className="col-span-2 grid grid-cols-subgrid items-center text-xs text-fg-2"
                  >
                    <span className="num max-w-full justify-self-start rounded-sm border border-line bg-inset px-1.5 py-0.5 text-[11.5px] leading-4 [overflow-wrap:anywhere]">
                      {breakable(a)}
                    </span>
                    {bindingScope(a)}
                  </li>
                ))}
              </ul>
            )}
          </Section>

          {loading ? (
            <div aria-busy="true" className="flex flex-col gap-3">
              <p role="status" className="sr-only">
                Loading process details…
              </p>
              <SkeletonLine className="h-3.5 w-36" />
              {[0, 1, 2, 3, 4].map((i) => (
                <span key={i} className="grid grid-cols-[92px_minmax(0,1fr)] gap-x-3">
                  <SkeletonLine className="w-14" />
                  <SkeletonLine className={i % 2 ? 'w-24' : 'w-40'} />
                </span>
              ))}
            </div>
          ) : (
            <>
              <section className="flex flex-col gap-2.5">
                {readError && (
                  <div
                    role="status"
                    className="flex flex-col gap-1 text-xs leading-[18px] text-fg-2"
                  >
                    <p className="break-words">
                      <strong className="font-semibold text-fg">{readError.title}.</strong>{' '}
                      {readError.message}
                      {readError.nextStep && ` ${readError.nextStep}`} The values below are from the
                      scan.
                    </p>
                    {readError.detail && <ErrorDetails detail={readError.detail} />}
                  </div>
                )}
                <h3
                  className={cn(
                    // The handoff's .ps-procname: 14/20 at 600, the panel's second level after the port.
                    'text-lg font-semibold [overflow-wrap:anywhere]',
                    p.processName === null && 'font-medium text-fg-2',
                  )}
                >
                  {p.processName === null ? 'Unknown process' : breakable(p.processName)}
                </h3>
                <dl className="grid grid-cols-[92px_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-[12.5px]">
                  <dt className={DT}>PID</dt>
                  <dd className="min-w-0">
                    {group.pid === null ? <Missing /> : <span className="num">{group.pid}</span>}
                  </dd>
                  <dt className={DT}>User</dt>
                  <dd className="min-w-0 break-words">
                    {p.user === null ? <Missing text={missingHandleField} /> : breakable(p.user)}
                  </dd>
                  <dt className={DT}>Parent PID</dt>
                  <dd className="min-w-0">
                    {p.parentPid === null ? (
                      <Missing />
                    ) : (
                      <span className="num">{p.parentPid}</span>
                    )}
                  </dd>
                  <dt className={DT}>Started</dt>
                  <dd className="min-w-0">
                    {started === null ? (
                      <Missing text={missingHandleField} />
                    ) : (
                      <>
                        {/* Two unbreakable halves with one wrap point between them, so a
                            narrow panel moves the age to the next line whole. */}
                        <span className="num whitespace-nowrap">{started.when}</span>{' '}
                        <span className="whitespace-nowrap text-fg-3">· {started.age}</span>
                      </>
                    )}
                  </dd>
                  <dt className={DT}>Metadata</dt>
                  <dd className="flex min-w-0 items-center">{METADATA[p.metadataStatus]}</dd>
                </dl>
              </section>

              <Section label="Executable path">
                {() => (
                  <div className="flex items-start gap-1.5 rounded-md border border-line bg-inset py-1.5 pr-1.5 pl-2">
                    {p.executablePath !== null ? (
                      <p className="num min-w-0 flex-1 pt-1 text-[11.5px] leading-[18px] [overflow-wrap:anywhere]">
                        {p.executablePath}
                      </p>
                    ) : (
                      <p
                        className={cn(
                          'min-w-0 flex-1 pt-1 text-xs leading-[18px]',
                          group.pid === KERNEL_PID ? 'text-fg-2' : 'text-fg-3',
                        )}
                      >
                        {group.pid === KERNEL_PID ? 'None · kernel process' : missingHandleField}
                      </p>
                    )}
                    <CopyPath path={p.executablePath} />
                  </div>
                )}
              </Section>

              {limitations.length > 0 && (
                <Section label="Limitations">
                  {(id) => (
                    <ul
                      aria-labelledby={id}
                      className="flex list-disc flex-col gap-1 pl-4 text-xs leading-[18px] text-fg-2"
                    >
                      {limitations.map((l) => (
                        <li key={l}>{l}</li>
                      ))}
                    </ul>
                  )}
                </Section>
              )}
            </>
          )}
        </div>

        <footer className="flex shrink-0 items-center gap-3 border-t border-line px-4 py-3">
          {/* One element in both states, so focus survives a refresh that makes it inert
              (C6.5). aria-disabled rather than disabled, so it stays focusable and announces
              its reason. */}
          <Button
            variant="danger"
            aria-disabled={blocked === null ? undefined : 'true'}
            aria-describedby={hintId}
            onClick={(e) =>
              blocked === null ? onTerminate(fresh?.termination === 'caution') : e.preventDefault()
            }
            className={cn(
              'shrink-0',
              blocked !== null && 'cursor-not-allowed opacity-45 hover:bg-transparent',
            )}
          >
            Terminate…
          </Button>
          {/* Always visible (handoff .ps-details__hint): an inert button says why without a
              hover, and an active one says what happens next (critique round 2). */}
          <p id={hintId} className="min-w-0 text-[11.5px] leading-4 text-pretty text-fg-3">
            {blocked ?? 'Asks for confirmation first.'}
          </p>
        </footer>
      </div>
    </>
  );
}
