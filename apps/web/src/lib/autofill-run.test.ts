import { describe, expect, it } from 'vitest';
import { autofillReducer, MAX_AUTOFILL_CALLS, runAutofill, type AutofillDelta, type AutofillRun } from './autofill-run';

describe('runAutofill', () => {
  it('should keep calling while the server says gaps remain', async () => {
    const answers: AutofillDelta[] = [
      { added: 3, remaining: true },
      { added: 2, remaining: true },
      { added: 1, remaining: false },
    ];
    const seen: AutofillRun[] = [];
    const final = await runAutofill(
      async (index) => answers[index] ?? { added: 0 },
      (run) => seen.push(run),
      () => false,
    );
    expect({ final, seen }).toEqual({
      final: { status: 'done', added: 6 },
      seen: [
        { status: 'running', added: 0, calls: 0 },
        { status: 'running', added: 3, calls: 1 },
        { status: 'running', added: 5, calls: 2 },
        { status: 'done', added: 6 },
      ],
    });
  });

  it('should stop when cancelled and count the moves of the call that just finished', async () => {
    let cancelled = false;
    const final = await runAutofill(
      async () => {
        cancelled = true;
        return { added: 4, remaining: true };
      },
      () => undefined,
      () => cancelled,
    );
    expect(final).toEqual({ status: 'cancelled', added: 4 });
  });

  it('should fail with the error message', async () => {
    const final = await runAutofill(
      async (index) => {
        if (index === 1) throw new Error('Explorer offline');
        return { added: 2, remaining: true };
      },
      () => undefined,
      () => false,
    );
    expect(final).toEqual({ status: 'failed', added: 2, message: 'Explorer offline' });
  });

  it('should stop after the call cap', async () => {
    const final = await runAutofill(
      async () => ({ added: 1, remaining: true }),
      () => undefined,
      () => false,
    );
    expect(final).toEqual({ status: 'done', added: MAX_AUTOFILL_CALLS });
  });
});

describe('autofillReducer', () => {
  it('should ignore progress once the run is over', () => {
    expect(autofillReducer({ status: 'done', added: 2 }, { type: 'progress', delta: { added: 5 } })).toEqual({
      status: 'done',
      added: 2,
    });
  });
});
