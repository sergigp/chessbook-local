import { useEffect, useMemo, useRef, useState } from 'react';
import { epdAfterLine, playLine } from '@chessbook/domain/chess/position';
import type { PracticeMode } from '@chessbook/domain/practice/practice-mode';
import type { Settings } from '@chessbook/domain/settings/settings';
import { BoardLayout, ModeBanner, SidePanel } from '../../board/board-layout';
import { Chessboard, type BoardArrow } from '../../board/chessboard';
import { MoveList } from '../../board/move-list';
import { useSteppedLine } from '../../board/use-stepped-line';
import { Button } from '../../ui/button';
import { Dialog } from '../../ui/dialog';
import { Icon } from '../../ui/icon';
import { PanelSection } from '../../ui/panel';
import { Skeleton } from '../../ui/skeleton';
import { Segmented } from '../../ui/tabs';
import { Toggle } from '../../ui/toggle';
import { EmptyState } from '../../ui/empty-state';
import type { PracticeApi, StartPracticeRequest } from './practice-api';
import { PracticeCounters } from './practice-counters';
import { promptText } from './practice-format';
import { canPlay, isMidSession, type PracticeState } from './practice-reducer';
import { PracticeSummary } from './practice-summary';
import { usePracticeSession } from './use-practice-session';
import styles from './practice.module.css';

/** Delay between auto-played moves in practice. */
const PRACTICE_STEP_MS = 240;

export interface PracticeSessionViewProps {
  readonly api: PracticeApi;
  readonly sessionId?: string;
  readonly request: StartPracticeRequest;
  readonly settings: Settings;
  /** subtitle: repertoire name or "All repertoires" */
  readonly scopeLabel: (repertoireId: string | undefined) => string;
  readonly onStarted: (sessionId: string) => void;
  readonly onFinished: () => void;
  readonly onExit: () => void;
  readonly onKeepPracticing: () => void;
  readonly onRestart: (mode: PracticeMode) => void;
}

/** One practice session: board, counters, prompt, hints, pause/continue and the end screen. */
export function PracticeSessionView(props: PracticeSessionViewProps) {
  const { settings } = props;
  const session = usePracticeSession({
    api: props.api,
    sessionId: props.sessionId,
    request: props.request,
    pauseAfterMove: settings.pauseAfterMove,
    onStarted: props.onStarted,
    onFinished: props.onFinished,
  });
  const { state } = session;
  const [confirmExit, setConfirmExit] = useState(false);
  const { line: shown, animating } = useSteppedLine(state.board?.line ?? [], PRACTICE_STEP_MS);
  const played = useMemo(() => playLine([...shown]) ?? [], [shown]);
  const epd = epdAfterLine([...shown]) ?? epdAfterLine([]) ?? '';
  const side = state.board?.side ?? 'white';
  const playable = canPlay(state, animating);
  const hintLevel = state.step?.hintLevel ?? 0;

  const exit = () => (isMidSession(state) ? setConfirmExit(true) : props.onExit());
  usePracticeKeys({
    onHint: session.requestHint,
    onContinue: () => (state.phase === 'paused' || state.phase === 'holding') && session.advance(),
    onExit: exit,
    enabled: !confirmExit,
  });

  const arrows: BoardArrow[] =
    hintLevel >= 2 && state.hint?.uci && playable
      ? [{ from: state.hint.uci.slice(0, 2), to: state.hint.uci.slice(2, 4), brush: 'amber' }]
      : [];

  const board = (
    <div className={styles.boardFrame}>
      <Chessboard
        epd={epd}
        orientation={side}
        movableColor={playable ? side : 'none'}
        lastMove={shown.at(-1)}
        arrows={arrows}
        animation={settings.animation}
        onMove={session.play}
        rejectedMove={state.rejected}
        onRejectionEnd={session.rejectionEnded}
      />
      {state.feedback && (
        <span
          key={state.feedback.key}
          className={`${styles.flash} ${state.feedback.result === 'correct' ? styles.flashCorrect : styles.flashWrong}`}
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
            title={state.phase === 'done' ? 'Practice' : 'Practicing moves'}
            subtitle={state.board ? props.scopeLabel(state.board.repertoireId) : undefined}
            onBack={exit}
            actions={
              state.step &&
              state.phase !== 'done' && (
                <PracticeCounters due={state.step.dueRemaining} correct={state.step.correct} wrong={state.step.wrong} />
              )
            }
            footer={footerFor(state, playable, session)}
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
  const step = state.step;
  const showPlaceholder = state.phase === 'prompt' || state.phase === 'submitting';
  const answered = (step?.correct ?? 0) + (step?.wrong ?? 0);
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
      {answered === 0 && step && state.phase === 'prompt' && (
        <ModeSwitcher mode={step.mode} onChange={props.onRestart} />
      )}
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
  const side = state.board?.side ?? 'white';
  if (state.phase === 'paused') {
    return <p className={`${styles.status} ${styles.statusCorrect}`}>Correct! Take a moment, then continue.</p>;
  }
  if (state.phase === 'holding') return <p className={`${styles.status} ${styles.statusCorrect}`}>Correct!</p>;
  if (state.feedback?.result === 'wrong' && state.phase === 'prompt') {
    return <p className={`${styles.status} ${styles.statusWrong}`}>That’s not your repertoire move. Try again.</p>;
  }
  return (
    <p className={`${styles.status} ${playable ? '' : styles.statusWaiting}`}>
      <span className={styles.sideDot} data-side={side} aria-hidden />
      {promptText(plies, side)}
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

const MODE_OPTIONS = [
  { id: 'individual', label: 'Individual moves' },
  { id: 'lines', label: 'Complete lines' },
] as const;

function ModeSwitcher({
  mode,
  onChange,
}: {
  readonly mode: PracticeMode;
  readonly onChange: (mode: PracticeMode) => void;
}) {
  const lines = mode !== 'individual';
  return (
    <PanelSection title="Practice mode">
      <Segmented
        label="Practice mode"
        size="sm"
        options={MODE_OPTIONS}
        value={lines ? 'lines' : 'individual'}
        onChange={(id) => onChange(id === 'individual' ? 'individual' : 'lines-every-time')}
      />
      {lines && (
        <Toggle
          checked={mode === 'lines-once-per-session'}
          onChange={(once) => onChange(once ? 'lines-once-per-session' : 'lines-every-time')}
          label="Ask each move once per session"
          description="Moves you already got right are played for you."
        />
      )}
      <p className={styles.modeHelp}>
        {lines
          ? 'Play every move of a line from move one, like in a game.'
          : 'Jump straight to each due move and answer it.'}
      </p>
    </PanelSection>
  );
}

function footerFor(
  state: PracticeState,
  playable: boolean,
  session: { readonly requestHint: () => void; readonly advance: () => void },
) {
  if (state.phase === 'paused') {
    return (
      <Button variant="primary" size="lg" block onClick={session.advance} autoFocus>
        Continue
        <kbd className={styles.kbd}>Space</kbd>
      </Button>
    );
  }
  if (state.phase !== 'prompt' && state.phase !== 'submitting') return undefined;
  const level = state.step?.hintLevel ?? 0;
  return (
    <Button
      block
      size="lg"
      icon={<Icon name="bulb" size={16} />}
      onClick={session.requestHint}
      loading={state.hintPending}
      disabled={level >= 2 || !playable}
    >
      {level === 0
        ? 'I don’t know, give me a hint'
        : level === 1
          ? 'I don’t know, show me the answer'
          : 'Play the move shown'}
      <kbd className={styles.kbd}>H</kbd>
    </Button>
  );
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
  if (phase === 'done' || phase === 'failed') return null;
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

/** `h` hint, Space continue, Esc leave. Ignored while typing or with modifiers. */
function usePracticeKeys(handlers: {
  readonly onHint: () => void;
  readonly onContinue: () => void;
  readonly onExit: () => void;
  readonly enabled: boolean;
}) {
  const latest = useRef(handlers);
  useEffect(() => {
    latest.current = handlers;
  });
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const { enabled, onHint, onContinue, onExit } = latest.current;
      if (!enabled || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      if (isTyping(event.target)) return;
      if (event.key === 'h' || event.key === 'H') onHint();
      else if (event.key === ' ') {
        if (event.target instanceof HTMLButtonElement) return;
        event.preventDefault();
        onContinue();
      } else if (event.key === 'Escape') onExit();
      else return;
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
}
