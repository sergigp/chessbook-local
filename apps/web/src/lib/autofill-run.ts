/** Server answer to one `POST /repertoires/:id/autofill` call. */
export interface AutofillDelta {
  readonly added: number;
  readonly remaining?: boolean | undefined;
}

/** Progress of an autofill that may need many calls (each call is capped server-side). */
export type AutofillRun =
  | { readonly status: 'idle' }
  | { readonly status: 'running'; readonly added: number; readonly calls: number }
  | { readonly status: 'done'; readonly added: number }
  | { readonly status: 'cancelled'; readonly added: number }
  | { readonly status: 'failed'; readonly added: number; readonly message: string };

export type AutofillEvent =
  | { readonly type: 'start' }
  | { readonly type: 'progress'; readonly delta: AutofillDelta }
  | { readonly type: 'cancel' }
  | { readonly type: 'fail'; readonly message: string };

/** Safety net: stop after this many calls even if the server keeps saying `remaining`. */
export const MAX_AUTOFILL_CALLS = 60;

export const IDLE_RUN: AutofillRun = { status: 'idle' };

export function autofillReducer(run: AutofillRun, event: AutofillEvent): AutofillRun {
  switch (event.type) {
    case 'start':
      return { status: 'running', added: 0, calls: 0 };
    case 'progress': {
      if (run.status !== 'running') return run;
      const added = run.added + event.delta.added;
      const calls = run.calls + 1;
      return event.delta.remaining && calls < MAX_AUTOFILL_CALLS
        ? { status: 'running', added, calls }
        : { status: 'done', added };
    }
    case 'cancel':
      return run.status === 'running' ? { status: 'cancelled', added: run.added } : run;
    case 'fail':
      return run.status === 'running' ? { status: 'failed', added: run.added, message: event.message } : run;
    default: {
      const never: never = event;
      return never;
    }
  }
}

/**
 * Calls `call` until the run is no longer running (server says nothing remains, cancel, failure, call cap).
 * Returns the final run.
 */
export async function runAutofill(
  call: (callIndex: number) => Promise<AutofillDelta>,
  onChange: (run: AutofillRun) => void,
  isCancelled: () => boolean,
): Promise<AutofillRun> {
  const step = async (run: AutofillRun): Promise<AutofillRun> => {
    if (run.status !== 'running') return run;
    // the moves of the call that just finished are saved even when the user stopped meanwhile
    const called = autofillReducer(run, await nextEvent(call, run.calls));
    const next = isCancelled() ? autofillReducer(called, { type: 'cancel' }) : called;
    onChange(next);
    return step(next);
  };
  const started = autofillReducer(IDLE_RUN, { type: 'start' });
  onChange(started);
  return step(started);
}

async function nextEvent(call: (callIndex: number) => Promise<AutofillDelta>, index: number): Promise<AutofillEvent> {
  try {
    return { type: 'progress', delta: await call(index) };
  } catch (error) {
    return { type: 'fail', message: error instanceof Error ? error.message : 'Autofill failed' };
  }
}
