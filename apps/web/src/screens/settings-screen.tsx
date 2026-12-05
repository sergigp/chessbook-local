import { useState, type ReactNode } from 'react';
import type { PracticeMode } from '@chessbook/domain/practice/practice-mode';
import { Username } from '@chessbook/domain/settings/username';
import type { AnimationSpeed } from '@chessbook/domain/settings/animation-speed';
import type { PauseAfterMove } from '@chessbook/domain/settings/pause-after-move';
import { Breadcrumb } from '../components/breadcrumb';
import { useResetPractice } from '../queries/practice';
import { useSettings, useUpdateSettings } from '../queries/settings';
import { CoverageDepthPicker } from '../components/repertoire/coverage-depth-picker';
import { RadioList } from '../components/ui/radio-list';
import { RatingFields } from '../components/repertoire/rating-fields';
import { TextField } from '../components/ui/text-field';
import { Button } from '../components/ui/button';
import { Dialog } from '../components/ui/dialog';
import { NumberStepper } from '../components/ui/number-stepper';
import { Card } from '../components/ui/card';
import { Segmented } from '../components/ui/segmented';
import { useToast } from '../hooks/use-toast';
import { Toggle } from '../components/ui/toggle';
import { toWinningThreshold, WINNING_THRESHOLD_OPTIONS } from '../lib/winning-threshold';
import page from './page.module.css';
import styles from './settings-screen.module.css';

const PRACTICE_MODES: readonly { readonly id: PracticeMode; readonly title: string; readonly note: string }[] = [
  {
    id: 'individual',
    title: 'Individual moves',
    note: 'Practise each due move on its own, starting from the position where it comes up.',
  },
  {
    id: 'lines-every-time',
    title: 'Complete lines (every time)',
    note: 'Play whole lines from the first move. Every one of your moves is asked, every time.',
  },
  {
    id: 'lines-once-per-session',
    title: 'Complete lines (once per session)',
    note: 'Play whole lines, but moves you already got right this session are played for you.',
  },
];

const PAUSE_OPTIONS: readonly { readonly id: PauseAfterMove; readonly label: string }[] = [
  { id: 'never', label: 'Never' },
  { id: 'mistakes', label: 'After mistakes' },
  { id: 'always', label: 'Always' },
];

const ANIMATION_OPTIONS: readonly { readonly id: AnimationSpeed; readonly label: string }[] = [
  { id: 'none', label: 'Off' },
  { id: 'fast', label: 'Fast' },
  { id: 'normal', label: 'Normal' },
  { id: 'slow', label: 'Slow' },
];

/** `/settings`: rating, coverage depth, practice, board and accounts; reset learning. */
export function SettingsScreen() {
  const { settings } = useSettings();
  const update = useUpdateSettings();
  const toast = useToast();
  const [confirmReset, setConfirmReset] = useState(false);
  const save = (patch: Parameters<typeof update.mutate>[0]) =>
    update.mutate(patch, { onError: (error) => toast.show(error.message, { tone: 'danger' }) });
  const reset = useResetPractice();
  const resetLearning = () =>
    reset.mutate(undefined, {
      onSuccess: () => {
        setConfirmReset(false);
        toast.show('Learning progress reset', { tone: 'success' });
      },
      onError: (error) => toast.show(error.message, { tone: 'danger' }),
    });

  return (
    <div className={`${page.page} ${page.narrow}`}>
      <Breadcrumb items={[{ label: 'Settings' }]} />
      <h1 className={page.title}>Settings</h1>

      <Card title="Your rating">
        <p className={page.muted}>Move statistics come from players around this rating in this time control.</p>
        <RatingFields value={settings} chesscomUsername={settings.chesscomUsername} onChange={save} />
      </Card>

      <Card title="Coverage depth">
        <p className={page.muted}>
          Cover the positions you reach in at least 1 in N games. Each repertoire can override this.
        </p>
        <CoverageDepthPicker
          value={settings.coverageThreshold}
          onChange={(threshold) => threshold && save({ coverageThreshold: threshold })}
        />
      </Card>

      <Card title="Winning lines">
        <p className={page.muted}>End a line once the engine gives you at least this advantage.</p>
        <Segmented
          label="Winning threshold"
          options={WINNING_THRESHOLD_OPTIONS}
          value={String(settings.winningThreshold)}
          onChange={(id) => save({ winningThreshold: toWinningThreshold(id) })}
        />
      </Card>

      <Card title="Practice">
        <RadioList
          label="Practice mode"
          options={PRACTICE_MODES}
          value={settings.practiceMode}
          onChange={(practiceMode) => save({ practiceMode })}
        />
        <Row title="Daily goal" description="Moves to practise each day to keep your streak.">
          <NumberStepper
            label={undefined}
            value={settings.dailyGoal}
            min={1}
            max={500}
            onChange={(dailyGoal) => save({ dailyGoal })}
          />
        </Row>
        <Row title="Pause after playing a move" description="Wait for you before moving on to the next move.">
          <Segmented
            label="Pause after playing a move"
            size="sm"
            options={PAUSE_OPTIONS}
            value={settings.pauseAfterMove}
            onChange={(pauseAfterMove) => save({ pauseAfterMove })}
          />
        </Row>
      </Card>

      <Card title="Board">
        <Toggle
          checked={settings.sound}
          onChange={(sound) => save({ sound })}
          label="Sounds"
          description="Move, capture and practice feedback sounds."
        />
        <Row title="Piece animation">
          <Segmented
            label="Piece animation"
            size="sm"
            options={ANIMATION_OPTIONS}
            value={settings.animation}
            onChange={(animation) => save({ animation })}
          />
        </Row>
      </Card>

      <Card title="Online accounts">
        <p className={page.muted}>Used to review your games and detect your rating. Nothing is posted anywhere.</p>
        <div className={styles.accounts}>
          <TextField
            label="Chess.com username"
            value={settings.chesscomUsername ?? ''}
            placeholder="username"
            autoComplete="off"
            validate={validateUsername}
            onCommit={(value) => save({ chesscomUsername: value.trim() || null })}
          />
          <TextField
            label="Lichess username"
            value={settings.lichessUsername ?? ''}
            placeholder="username"
            autoComplete="off"
            validate={validateUsername}
            onCommit={(value) => save({ lichessUsername: value.trim() || null })}
          />
        </div>
      </Card>

      <Card title="Reset all learning" className={styles.danger}>
        <Row
          title="Start practice over"
          description="Forget what you have practised: every move becomes new and due. Your repertoires stay."
        >
          <Button variant="danger" onClick={() => setConfirmReset(true)}>
            Reset learning
          </Button>
        </Row>
      </Card>

      <Dialog
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        title="Reset all learning?"
        description="Practice history and mastery are erased for every repertoire; your streak and today’s progress are kept. This cannot be undone."
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmReset(false)}>
              Cancel
            </Button>
            <Button variant="danger" loading={reset.isPending} onClick={resetLearning}>
              Reset learning
            </Button>
          </>
        }
      />
    </div>
  );
}

function Row({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <div className={styles.row}>
      <div className={styles.rowText}>
        <span className={styles.rowTitle}>{title}</span>
        {description && <span className={page.muted}>{description}</span>}
      </div>
      {children}
    </div>
  );
}

function validateUsername(value: string): string | undefined {
  if (value.trim() === '') return undefined;
  const parsed = Username.safeParse(value);
  return parsed.success ? undefined : (parsed.error.issues[0]?.message ?? 'Invalid username');
}
