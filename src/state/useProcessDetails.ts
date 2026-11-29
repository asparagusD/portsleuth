// Loads fresh process details for the open panel (get_process_details). Every request gets an
// id, and only the newest one may write: a slow answer for an earlier row (or an earlier
// request for the same row) is dropped, so rapid selection changes never show the wrong
// process. A new scan refetches the same PID in the background, keeping the shown answer.
import { useEffect, useRef, useState } from 'react';
import { getProcessDetails } from '../lib/api';
import type { AppError, ProcessDetails } from '../lib/types';

export type DetailsState =
  | { status: 'none' }
  | { status: 'loading' }
  | { status: 'ready'; details: ProcessDetails }
  | { status: 'error'; error: AppError };

type Answer = { pid: number; state: Extract<DetailsState, { status: 'ready' | 'error' }> };

/**
 * `none` when there is no PID to look up (the OS reported no owning process). `refreshKey`
 * changes with each scan and triggers a refetch; `frozen` keeps the last answer and stops
 * asking (the row is gone from the scan).
 */
export function useProcessDetails(
  pid: number | null,
  refreshKey: string | null,
  frozen = false,
): DetailsState {
  const [answer, setAnswer] = useState<Answer | null>(null);
  const latest = useRef(0);

  useEffect(() => {
    if (pid === null || frozen) return;
    const request = ++latest.current;
    const settle = (state: Answer['state']) => {
      if (request === latest.current) setAnswer({ pid, state });
    };
    getProcessDetails(pid).then(
      (details) => settle({ status: 'ready', details }),
      (error: AppError) => settle({ status: 'error', error }),
    );
    // Leaving this request (new PID, new scan, unmount) makes its answer stale.
    return () => {
      latest.current += 1;
    };
  }, [pid, refreshKey, frozen]);

  if (pid === null) return { status: 'none' };
  return answer?.pid === pid ? answer.state : { status: 'loading' };
}
