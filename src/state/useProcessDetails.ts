// Loads fresh process details for the open panel (get_process_details). An answer is kept only
// while its PID is still the one asked for, so a slow reply for an earlier row never replaces
// the current one; C5.3 adds settling for rapid selection changes and the exited states.
import { useEffect, useState } from 'react';
import { getProcessDetails } from '../lib/api';
import type { AppError, ProcessDetails } from '../lib/types';

export type DetailsState =
  | { status: 'none' }
  | { status: 'loading' }
  | { status: 'ready'; details: ProcessDetails }
  | { status: 'error'; error: AppError };

type Answer = { pid: number; state: Extract<DetailsState, { status: 'ready' | 'error' }> };

/** `none` when there is no PID to look up (the OS reported no owning process). */
export function useProcessDetails(pid: number | null): DetailsState {
  const [answer, setAnswer] = useState<Answer | null>(null);

  useEffect(() => {
    if (pid === null) return;
    let current = true;
    getProcessDetails(pid).then(
      (details) => current && setAnswer({ pid, state: { status: 'ready', details } }),
      (error: AppError) => current && setAnswer({ pid, state: { status: 'error', error } }),
    );
    return () => {
      current = false;
    };
  }, [pid]);

  if (pid === null) return { status: 'none' };
  return answer?.pid === pid ? answer.state : { status: 'loading' };
}
