import { useMemo, useState } from 'react';
import { epdAfterLine, playLine } from '@chessbook/domain/chess/position';
import type { PracticeMode } from '@chessbook/domain/practice/practice-mode';
import type { Settings } from '@chessbook/domain/settings/settings';
import { BoardLayout } from '../board/board-layout';
import { ModeBanner } from '../board/mode-banner';
import { SidePanel } from '../board/side-panel';
import { Chessboard } from '../board/chessboard';
import { MoveList } from '../board/move-list';
import { useSteppedLine } from '../../hooks/use-stepped-line';
import { Button } from '../ui/button';
import { Dialog } from '../ui/dialog';
import { Icon } from '../ui/icon';
import { Skeleton } from '../ui/skeleton';
import { EmptyState } from '../ui/empty-state';
import type { StartPracticeRequest } from '../../api/practice';
import { PracticeCounters } from './practice-counters';
import { practiceFooter, type PracticeFooter } from '../../lib/practice-footer';
import { hintArrows } from '../../lib/practice-hint';
import { awaitsAnswer, canContinue, canSwitchMode, practiceTitle, showsShortcuts } from '../../lib/practice-panel';
import { practiceStatus, type PracticeStatusTone } from '../../lib/practice-status';
import { canPlay, isMidSession, type PracticeFeedback, type PracticeState } from '../../lib/practice-reducer';
import { PracticeSummary } from './practice-summary';
import { usePracticeKeys } from '../../hooks/use-practice-keys';
import { usePracticeSession } from '../../hooks/use-practice-session';
import { PracticeModeSwitcher } from './practice-mode-switcher';
import styles from './practice.module.css';

/** Delay between auto-played moves in practice. */
const PRACTICE_STEP_MS = 240;

/** Board flash class per answer result. */
const FLASH_CLASS: Record<PracticeFeedback['result'], string | undefined> = {
  correct: styles.flashCorrect,
  wrong: styles.flashWrong,
};

/** Status line class per tone. */
const TONE_CLASS: Record<PracticeStatusTone, string | undefined> = {
  correct: styles.statusCorrect,
  wrong: styles.statusWrong,
  prompt: '',
  waiting: styles.statusWaiting,
};

export interface PracticeSessionViewProps {
  readonly sessionId?: string;
  readonly request: StartPracticeRequest;
  readonly settings: Settings;
  /** subtitle: repertoire name or "All repertoires" */
  readonly scopeLabel: (repertoireId: string | undefined) => string;
  readonly onStarted: (sessionId: string) => void;
  readonly onExit: () => void;
  readonly onKeepPracticing: () => void;
  readonly onRestart: (mode: PracticeMode) => void;
}

/** One practice session: board, counters, prompt, hints, pause/continue and the end screen. */
export function PracticeSessionView(props: PracticeSessionViewProps) {
  const { settings } = props;
  const session = usePracticeSession({
    sessionId: props.sessionId,
    request: props.request,
    pauseAfterMove: settings.pauseAfterMove,
    onStarted: props.onStarted,
  });
  const { state } = session;
  const [confirmExit, setConfirmExit] = useState(false);
  const { line: shown, animating } = useSteppedLine(state.board?.line ?? [], PRACTICE_STEP_MS);
  const played = useMemo(() => playLine([...shown]) ?? [], [shown]);
  const epd = epdAfterLine([...shown]) ?? epdAfterLine([]) ?? '';
  const side = state.board?.side ?? 'white';
  const playable = canPlay(state, animating);
  const footer = practiceFooter(state, playable);

  const exit = () => (isMidSession(state) ? setConfirmExit(true) : props.onExit());
  usePracticeKeys({
    onHint: session.requestHint,
    onContinue: () => canContinue(state) && session.advance(),
    onExit: exit,
    enabled: !confirmExit,
  });

  const board = (
    <div className={styles.boardFrame}>
      <Chessboard
        epd={epd}
        orientation={side}
        movableColor={playable ? side : 'none'}
        lastMove={shown.at(-1)}
        arrows={hintArrows(state, playable)}
        animation={settings.animation}
        onMove={session.play}
        rejectedMove={state.rejected}
        onRejectionEnd={session.rejectionEnded}
      />
      {state.feedback && (
        <span
          key={state.feedback.key}
          className={`${styles.flash} ${FLASH_CLASS[state.feedback.result]}`}
          aria-hidden
        />
      )}
    </div>
  );

  return (
    <>
      <BoardLayout
        board={board}
        underBoard={<ShortcutBar phase={state.phase} />}
        panel={
          <SidePanel
            banner={<ModeBanner mode="practice" hint="Play the moves you saved. Your repertoire is not changed." />}
            title={practiceTitle(state.phase)}
            subtitle={state.board ? props.scopeLabel(state.board.repertoireId) : undefined}
            onBack={exit}
            actions={
              state.step &&
              state.phase !== 'done' && (
                <PracticeCounters due={state.step.dueRemaining} correct={state.step.correct} wrong={state.step.wrong} />
              )
            }
            footer={
              footer.kind !== 'none' && (
                <PracticeFooterButton footer={footer} onHint={session.requestHint} onContinue={session.advance} />
              )
            }
          >
            <PanelBody
              state={state}
              sans={played.map((move) => move.san)}
              playable={playable}
              settings={settings}
              props={props}
            />
          </SidePanel>
        }
      />
      <Dialog
        open={confirmExit}
        onClose={() => setConfirmExit(false)}
        title="Leave practice?"
        description="Your answers so far are saved. Moves you haven’t reached stay due."
        footer={
          <>
            <Button onClick={() => setConfirmExit(false)}>Keep practicing</Button>
            <Button variant="primary" onClick={props.onExit}>
              Leave
            </Button>
          </>
        }
      />
    </>
  );
}

function PanelBody({
  state,
  sans,
  playable,
  settings,
  props,
}: {
  readonly state: PracticeState;
  readonly sans: readonly string[];
  readonly playable: boolean;
  readonly settings: Settings;
  readonly props: PracticeSessionViewProps;
}) {
  if (state.phase === 'loading') return <LoadingBody />;
  if (state.phase === 'failed') {
    return (
      <EmptyState
        title="This practice session can’t be opened"
        description={state.error}
        action={
          <Button variant="primary" onClick={() => props.onRestart(settings.practiceMode)}>
            Start a new session
          </Button>
        }
      />
    );
  }
  if (state.phase === 'done') {
    return (
      <PracticeSummary
        summary={state.step?.summary}
        onContinue={props.onExit}
        onKeepPracticing={props.request.all ? undefined : props.onKeepPracticing}
      />
    );
  }
  const showPlaceholder = awaitsAnswer(state);
  return (
    <div className={styles.body}>
      <StatusLine state={state} plies={sans.length} playable={playable} />
      <div className={styles.moves}>
        <MoveList
          sans={sans}
          currentPly={sans.length}
          placeholder={showPlaceholder}
          openingName={state.board?.openingName}
        />
        {showPlaceholder && <HintCard state={state} />}
      </div>
      {state.error && <p className={styles.error}>{state.error}</p>}
      {state.step && canSwitchMode(state) && <PracticeModeSwitcher mode={state.step.mode} onChange={props.onRestart} />}
    </div>
  );
}

function StatusLine({
  state,
  plies,
  playable,
}: {
  readonly state: PracticeState;
  readonly plies: number;
  readonly playable: boolean;
}) {
  const status = practiceStatus(state, plies, playable);
  return (
    <p className={`${styles.status} ${TONE_CLASS[status.tone]}`}>
      {status.side && <span className={styles.sideDot} data-side={status.side} aria-hidden />}
      {status.text}
    </p>
  );
}

function HintCard({ state }: { readonly state: PracticeState }) {
  const { hint } = state;
  if (!hint) return null;
  return (
    <div className={styles.hint} role="note">
      <Icon name="bulb" size={16} />
      <div className={styles.hintText}>
        {hint.san && (
          <p className={styles.hintMove}>
            Play <strong>{hint.san}</strong>
          </p>
        )}
        <p className={styles.hintOpening}>{hint.openingName ?? 'No opening name for this move'}</p>
        {hint.note && <p className={styles.hintNote}>{hint.note}</p>}
      </div>
    </div>
  );
}

function PracticeFooterButton({
  footer,
  onHint,
  onContinue,
}: {
  readonly footer: Exclude<PracticeFooter, { readonly kind: 'none' }>;
  readonly onHint: () => void;
  readonly onContinue: () => void;
}) {
  switch (footer.kind) {
    case 'continue':
      return (
        <Button variant="primary" size="lg" block onClick={onContinue} autoFocus>
          Continue
          <kbd className={styles.kbd}>Space</kbd>
        </Button>
      );
    case 'hint':
      return (
        <Button
          block
          size="lg"
          icon={<Icon name="bulb" size={16} />}
          onClick={onHint}
          loading={footer.loading}
          disabled={footer.disabled}
        >
          {footer.label}
          <kbd className={styles.kbd}>H</kbd>
        </Button>
      );
    default: {
      const exhaustive: never = footer;
      return exhaustive;
    }
  }
}

function LoadingBody() {
  return (
    <div className={styles.body}>
      <Skeleton width="70%" height={20} />
      <Skeleton width="45%" />
      <Skeleton width="85%" />
    </div>
  );
}

function ShortcutBar({ phase }: { readonly phase: PracticeState['phase'] }) {
  if (!showsShortcuts(phase)) return null;
  return (
    <p className={styles.shortcuts}>
      <span>
        <kbd className={styles.kbd}>H</kbd> hint
      </span>
      <span>
        <kbd className={styles.kbd}>Space</kbd> continue
      </span>
      <span>
        <kbd className={styles.kbd}>Esc</kbd> leave
      </span>
    </p>
  );
}
