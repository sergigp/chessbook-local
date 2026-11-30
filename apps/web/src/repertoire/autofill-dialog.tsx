import { useEffect, useRef, useState } from 'react';
import type { AutofillWeights } from '@chessbook/domain/repertoire/autofill-weights';
import { api, ApiError, unwrap } from '../app/api-client';
import { Button } from '../ui/button';
import { Dialog } from '../ui/dialog';
import { NumberStepper } from '../ui/number-stepper';
import { useToast } from '../ui/toast';
import { IDLE_RUN, runAutofill, type AutofillDelta, type AutofillRun } from './autofill-run';
import { plural } from './format';
import { useInvalidateRepertoire } from './use-repertoire-queries';
import styles from './autofill-dialog.module.css';

export const AUTOFILL_POINTS = 6;
export const DEFAULT_WEIGHTS: AutofillWeights = { effectiveness: 2, soundness: 2, learnability: 2 };

const CRITERIA: readonly {
  readonly key: keyof AutofillWeights;
  readonly label: string;
  readonly description: string;
}[] = [
  { key: 'effectiveness', label: 'Effectiveness', description: 'More wins at your level' },
  { key: 'soundness', label: 'Soundness', description: 'Less risk, engine-approved moves' },
  { key: 'learnability', label: 'Learnability', description: 'More intuitive, popular moves' },
];

/** Refresh the screens behind the dialog every N calls while a long autofill runs. */
const REFRESH_EVERY_CALLS = 3;

export interface AutofillDialogProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly repertoireId: string;
  /** fill only the gap at this position; every gap (biggest first) when omitted */
  readonly gapEpd?: string;
  /** line reaching that gap: saved first so the autofilled moves are reachable from the start */
  readonly gapLine?: readonly string[];
  /** e.g. "after 1.e4 c5" */
  readonly target?: string;
}

/**
 * Chessbook's 6-point allocator (Effectiveness / Soundness / Learnability) and the autofill run with progress and
 * cancel. Calls `POST /autofill` again while the server says more remains.
 */
export function AutofillDialog({ open, onClose, repertoireId, gapEpd, gapLine, target }: AutofillDialogProps) {
  const toast = useToast();
  const invalidate = useInvalidateRepertoire();
  const [weights, setWeights] = useState<AutofillWeights>(DEFAULT_WEIGHTS);
  const [run, setRun] = useState<AutofillRun>(IDLE_RUN);
  const cancelled = useRef(false);
  const left = AUTOFILL_POINTS - weights.effectiveness - weights.soundness - weights.learnability;
  const running = run.status === 'running';

  useEffect(() => {
    if (!open) return;
    return () => {
      cancelled.current = true;
    };
  }, [open]);

  const start = async () => {
    cancelled.current = false;
    // the server's autofill does not save the opponent reply leading to the gap (reported), so walk it first
    if (gapEpd && gapLine && gapLine.length > 0) {
      await api.api.repertoires[':id'].moves.$post({ param: { id: repertoireId }, json: { line: [...gapLine] } });
    }
    const call = (index: number) => autofillOnce(repertoireId, weights, gapEpd, index);
    const final = await runAutofill(
      call,
      (next) => {
        setRun(next);
        if (next.status === 'running' && next.calls > 0 && next.calls % REFRESH_EVERY_CALLS === 0) {
          void invalidate(repertoireId);
        }
      },
      () => cancelled.current,
    );
    await invalidate(repertoireId);
    finish(final);
  };

  const finish = (final: AutofillRun) => {
    if (final.status === 'failed') {
      toast.show(final.message, { tone: 'danger' });
      return;
    }
    if (final.status === 'idle' || final.status === 'running') return;
    toast.show(
      final.added === 0
        ? 'Nothing to autofill here'
        : `Autofill added ${plural(final.added, 'move')}${final.status === 'cancelled' ? ' before you stopped it' : ''}`,
      { tone: final.added === 0 ? 'neutral' : 'success' },
    );
    setRun(IDLE_RUN);
    onClose();
  };

  const close = () => {
    cancelled.current = true;
    if (!running) {
      setRun(IDLE_RUN);
      onClose();
    }
  };

  return (
    <Dialog
      open={open}
      onClose={close}
      title={gapEpd ? 'Autofill this gap' : 'Autofill remaining gaps'}
      description={
        gapEpd
          ? `Pick moves for you ${target ?? 'from here'} until the lines become rare. You can remove autofilled moves later.`
          : 'Fill every gap, biggest first, with moves chosen for you. You can remove autofilled moves later in settings.'
      }
      footer={
        running ? (
          <Button onClick={close}>Stop</Button>
        ) : (
          <>
            <Button variant="ghost" onClick={close}>
              Cancel
            </Button>
            <Button variant="primary" onClick={() => void start()} disabled={left !== 0}>
              Autofill
            </Button>
          </>
        )
      }
    >
      <div className={styles.body}>
        <p className={styles.points} data-done={left === 0 || undefined}>
          {left === 0 ? 'All 6 points assigned' : `Assign ${plural(left, 'more point')}`}
        </p>
        <div className={styles.criteria}>
          {CRITERIA.map((criterion) => (
            <NumberStepper
              key={criterion.key}
              label={criterion.label}
              description={criterion.description}
              value={weights[criterion.key]}
              min={0}
              max={AUTOFILL_POINTS}
              pips
              canIncrement={left > 0 && !running}
              onChange={(value) => !running && setWeights({ ...weights, [criterion.key]: value })}
            />
          ))}
        </div>
        {run.status === 'running' && (
          <div className={styles.progress} role="status">
            <span className={styles.spinner} aria-hidden />
            <span>
              {run.added === 0 ? 'Looking up statistics…' : `Added ${plural(run.added, 'move')} so far…`}
              <span className={styles.hint}> Explorer lookups are rate limited, big gaps take a while.</span>
            </span>
          </div>
        )}
      </div>
    </Dialog>
  );
}

async function autofillOnce(
  id: string,
  weights: AutofillWeights,
  gapEpd: string | undefined,
  index: number,
): Promise<AutofillDelta> {
  try {
    return await unwrap(
      api.api.repertoires[':id'].autofill.$post({ param: { id }, json: { weights, ...(gapEpd ? { gapEpd } : {}) } }),
    );
  } catch (error) {
    // the gap was filled by an earlier call of this run: nothing left to do there
    if (gapEpd && index > 0 && error instanceof ApiError && error.status === 404) return { added: 0 };
    throw error;
  }
}
