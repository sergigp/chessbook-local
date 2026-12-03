import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { START_EPD } from '@chessbook/domain/chess/epd';
import { playLine, sideToMove } from '@chessbook/domain/chess/position';
import type { Side } from '@chessbook/domain/chess/side';
import type { Uci } from '@chessbook/domain/chess/uci';
import type { Gap } from '@chessbook/domain/repertoire/gap';
import { routes } from '../../routes';
import { useSettings } from '../../queries/settings';
import { BoardLayout } from '../board/board-layout';
import { ModeBanner } from '../board/mode-banner';
import { SidePanel } from '../board/side-panel';
import { Chessboard, type BoardArrow } from '../board/chessboard';
import { EvalBar } from '../board/eval-bar';
import { MoveList } from '../board/move-list';
import { useBoardNavigation } from '../../hooks/use-board-navigation';
import { useStockfish } from '../../hooks/use-stockfish';
import { AutofillDialog } from '../repertoire/autofill-dialog';
import { Dialog } from '../ui/dialog';
import { formatSanLine, moveLabel } from '../../lib/move-notation';
import { formatIncidence } from '../../lib/percent';
import { plural } from '../../lib/plural';
import { lineKey, parseLineParam } from '../../lib/line-param';
import { useRepertoireTree } from '../../queries/repertoires';
import { useStoredFlag } from '../../hooks/use-stored-flag';
import { Button } from '../ui/button';
import { Icon } from '../ui/icon';
import { PanelSection } from '../ui/panel-section';
import { useToast } from '../../hooks/use-toast';
import { Toggle } from '../ui/toggle';
import { AUTO_REPLY_MS, chooseAutoReply } from '../../lib/auto-reply';
import { nextTrail } from '../../lib/move-trail';
import { answeredReplies } from '../../lib/repertoire-tree';
import { replaceMove } from '../../lib/replace-move';
import { replyStatus } from '../../lib/reply-status';
import { ReplaceMoveDialog } from './replace-move-dialog';
import { CandidateList } from './candidate-list';
import { CandidateSkeleton } from './candidate-skeleton';
import { PlansList } from './plans-list';
import { ReplyList } from './reply-list';
import { SavedMoveCard } from './saved-move-card';
import {
  useMoveAction,
  usePlans,
  usePositionReport,
  usePrefetchReport,
  useRecordEvaluation,
  useRestoreMove,
  useSaveLine,
} from '../../queries/positions';
import { recordableScore } from '../../lib/engine-score';
import styles from './builder.module.css';

const ModelGamesPanel = lazy(() =>
  import('../model-games/model-games-panel').then((module) => ({ default: module.ModelGamesPanel })),
);

/** Browser evals at least this deep are sent to the server cache. */
const RECORD_DEPTH = 16;
const PLAN_ARROWS = 7;

export interface BuilderViewProps {
  readonly repertoireId: string;
  readonly side: Side;
  readonly line: readonly Uci[];
  readonly onNavigate: (line: Uci[]) => void;
  /** coverage threshold of the repertoire (decides which replies need an answer) */
  readonly threshold?: number | undefined;
  readonly biggestGap?: Gap | undefined;
  /** gap / autofill tools in the panel (off in onboarding) */
  readonly tools?: boolean;
  /** replaces the panel title (onboarding) */
  readonly title?: ReactNode;
  /** shown above the panel content */
  readonly intro?: ReactNode;
  /** extra panel footer content */
  readonly footer?: ReactNode;
  readonly backTo?: string;
  /** called once a new own move was saved */
  readonly onSaved?: (line: Uci[]) => void;
}

/**
 * The repertoire builder: board + eval + move list on the left, the position report on the right. Own turn: choose or
 * play a move (saved optimistically, then the most likely unanswered reply is auto-played); opponent turn: pick which
 * reply to prepare against.
 */
export function BuilderView(props: BuilderViewProps) {
  const { repertoireId, side, line, onNavigate, threshold, biggestGap, tools = true } = props;
  const toast = useToast();
  const { settings } = useSettings();
  const key = lineKey(line);
  const played = playLine([...line]) ?? [];
  const epd = played.at(-1)?.epdAfter ?? START_EPD;
  const myTurn = sideToMove(epd) === side;

  const [trail, setTrail] = useState<readonly Uci[]>(line);
  const currentTrail = nextTrail(trail, line);
  if (currentTrail !== trail) setTrail(currentTrail);
  const trailSans = (playLine([...currentTrail]) ?? []).map((move) => move.san);

  const [autoReplyFor, setAutoReplyFor] = useState<string | undefined>(undefined);
  const [hovered, setHovered] = useState<Uci | undefined>(undefined);
  const [showStats, setShowStats] = useStoredFlag('builder.showStats', true);
  const [engineOn, setEngineOn] = useStoredFlag('builder.engine', true);
  const [plansOn, setPlansOn] = useStoredFlag('builder.plans', false);
  const [flipped, setFlipped] = useState(false);
  const [autofillOpen, setAutofillOpen] = useState(false);
  const [modelGamesOpen, setModelGamesOpen] = useState(false);
  /** a new own move waiting for "replace or add as alternative" */
  const [replacing, setReplacing] = useState<Uci | undefined>(undefined);

  const reportQuery = usePositionReport(repertoireId, line);
  const report = reportQuery.isPlaceholderData ? undefined : reportQuery.data;
  const openingName = reportQuery.data?.openingName;
  const eco = reportQuery.data?.eco;
  const tree = useRepertoireTree(repertoireId);
  const answered = answeredReplies(tree.data ?? [], line);
  const plans = usePlans(line, side, plansOn);
  const prefetch = usePrefetchReport(repertoireId);
  const saveLine = useSaveLine(repertoireId);
  const moveAction = useMoveAction(repertoireId, line);
  const restoreMove = useRestoreMove(repertoireId);
  const recordEvaluation = useRecordEvaluation().mutate;

  const engine = useStockfish(epd, { enabled: engineOn });
  const recorded = useRef(new Set<string>());
  useEffect(() => {
    if (!report || engine.thinking || engine.depth < RECORD_DEPTH || recorded.current.has(epd)) return;
    if ((report.evaluation?.depth ?? 0) >= engine.depth) return;
    const score = recordableScore({ cp: engine.cp, mate: engine.mate });
    if (!score) return;
    recorded.current.add(epd);
    recordEvaluation({ epd, depth: engine.depth, score, bestUci: engine.bestUci });
  }, [report, engine.thinking, engine.depth, engine.cp, engine.mate, engine.bestUci, epd, recordEvaluation]);

  const savedMine = myTurn && report ? report.savedMoves.filter((move) => move.mine) : [];
  const enabledSaved = savedMine.filter((move) => !move.disabled);
  const savedUcis = new Set(savedMine.map((move) => move.uci));
  const candidates = report?.candidates.filter((candidate) => !savedUcis.has(candidate.uci)) ?? [];
  const incidence = report?.incidence;
  const upcoming = !myTurn && report ? chooseAutoReply(report.candidates, answered, incidence, threshold) : undefined;
  const autoReplying = autoReplyFor === key && upcoming !== undefined;

  const latestNavigate = useRef(onNavigate);
  useEffect(() => {
    latestNavigate.current = onNavigate;
  });
  useEffect(() => {
    if (autoReplyFor !== key || !upcoming) return;
    const timer = setTimeout(() => {
      setAutoReplyFor(undefined);
      latestNavigate.current([...parseLineParam(key), upcoming]);
    }, AUTO_REPLY_MS);
    return () => clearTimeout(timer);
  }, [autoReplyFor, key, upcoming]);

  const go = (next: Uci[], autoReply = false) => {
    setHovered(undefined);
    setAutoReplyFor(autoReply ? lineKey(next) : undefined);
    onNavigate(next);
  };

  const saveOwnMove = (uci: Uci) => {
    const next = [...line, uci];
    saveLine.mutate(next, {
      onSuccess: () => props.onSaved?.(next),
      onError: (error) => toast.show(`Could not save the move: ${error.message}`, { tone: 'danger' }),
    });
    go(next, true);
  };

  const chooseOwnMove = (uci: Uci) => {
    if (savedUcis.has(uci)) go([...line, uci], true);
    else if (savedMine.length > 0) setReplacing(uci);
    else saveOwnMove(uci);
  };

  /**
   * Saves `newUci`, then removes `oldUci` and everything saved after it. Saving first means a failed save leaves the
   * old move untouched; a failed removal leaves both moves saved.
   */
  const replaceOwnMove = async (oldUci: Uci, newUci: Uci) => {
    setReplacing(undefined);
    const next = [...line, newUci];
    const oldLabel = moveLabel(line.length, savedMine.find((move) => move.uci === oldUci)?.san ?? oldUci);
    const newLabel = moveLabel(line.length, playLine(next)?.at(-1)?.san ?? newUci);
    const outcome = await replaceMove({
      save: () => saveLine.mutateAsync(next),
      remove: () => moveAction.mutateAsync({ kind: 'remove', epd: report?.epd ?? epd, uci: oldUci }),
    });
    if (outcome.kind === 'save-failed') {
      toast.show(`Could not replace the move: ${outcome.error.message}`, { tone: 'danger' });
      return;
    }
    props.onSaved?.(next);
    if (outcome.kind === 'replaced') toast.show(`Replaced ${oldLabel} with ${newLabel}`, { tone: 'success' });
    else toast.show(`Saved ${newLabel} but could not remove ${oldLabel}: ${outcome.error.message}`, { tone: 'danger' });
    go(next, true);
  };

  const onBoardMove = (uci: Uci) => (myTurn ? chooseOwnMove(uci) : go([...line, uci]));

  const nextMove = myTurn ? enabledSaved[0]?.uci : upcoming;
  useBoardNavigation({
    ply: line.length,
    maxPly: currentTrail.length + (line.length === currentTrail.length && nextMove ? 1 : 0),
    enabled: !autofillOpen && !modelGamesOpen && !replacing,
    onNavigate: (ply) => {
      if (ply > currentTrail.length && nextMove) go([...line, nextMove], myTurn);
      else go(currentTrail.slice(0, ply));
    },
  });

  const remove = (uci: Uci, san: string) =>
    moveAction.mutate(
      { kind: 'remove', epd: report?.epd ?? epd, uci },
      {
        onSuccess: ({ removed, undoToken }) =>
          toast.show(removed > 1 ? `Removed ${san} and ${plural(removed - 1, 'move')} after it` : `Removed ${san}`, {
            duration: 6000,
            action: undoToken
              ? {
                  label: 'Undo',
                  onClick: () =>
                    restoreMove.mutate(undoToken, {
                      onError: (error) => toast.show(error.message, { tone: 'danger' }),
                    }),
                }
              : undefined,
          }),
        onError: (error) => toast.show(error.message, { tone: 'danger' }),
      },
    );

  const arrows = boardArrows({
    plans: plansOn ? (plans.data ?? []) : [],
    saved: enabledSaved.map((move) => move.uci),
    hovered,
    upcoming: autoReplying ? upcoming : undefined,
  });
  const useEngineScore = engineOn && engine.depth >= 10;
  const score = useEngineScore ? engine : report?.evaluation;
  const lastIndex = line.length - 1;
  const lastSan = played.at(-1)?.san;
  const isGap = myTurn && report !== undefined && enabledSaved.length === 0;
  const needed = incidence === undefined || threshold === undefined || incidence >= threshold;
  const atBiggestGap = biggestGap !== undefined && lineKey(biggestGap.line) === key;
  const orientation: Side = flipped ? (side === 'white' ? 'black' : 'white') : side;

  const title =
    props.title ??
    (myTurn
      ? lastSan
        ? `Choose a response to ${moveLabel(lastIndex, lastSan)}`
        : 'Choose your first move'
      : lastSan
        ? `What will your opponent play after ${moveLabel(lastIndex, lastSan)}?`
        : 'Which first move do you want to prepare against?');
  const subtitle =
    incidence !== undefined
      ? `You reach this position in ${formatIncidence(incidence)} of games`
      : (openingName ?? formatSanLine(played.map((move) => move.san)));

  const stepBack = () => go(currentTrail.slice(0, line.length - 1));
  const stepForward = () => {
    if (line.length < currentTrail.length) go(currentTrail.slice(0, line.length + 1));
    else if (nextMove) go([...line, nextMove], myTurn);
  };
  const canStepForward = line.length < currentTrail.length || nextMove !== undefined;

  const panel = (
    <SidePanel
      banner={
        <ModeBanner
          mode="build"
          hint="Moves you choose are saved to your repertoire."
          action={tools ? <Link to={routes.practice({ repertoireId })}>Practice it</Link> : undefined}
        />
      }
      title={title}
      subtitle={subtitle}
      backTo={props.backTo}
      actions={
        myTurn ? (
          <Toggle
            checked={showStats}
            onChange={setShowStats}
            label={<span className={styles.statsLabel}>Stats</span>}
          />
        ) : undefined
      }
      footer={
        (tools && biggestGap && !atBiggestGap) || props.footer ? (
          <div className={styles.footer}>
            {tools && biggestGap && !atBiggestGap && (
              <Button block onClick={() => go([...biggestGap.line])} icon={<Icon name="chevron-right" size={16} />}>
                Go to your biggest gap
                <span className={styles.footerMeta}>{formatIncidence(biggestGap.incidence)}</span>
              </Button>
            )}
            {props.footer}
          </div>
        ) : undefined
      }
    >
      {props.intro}
      {!report && reportQuery.isError ? (
        <div className={styles.emptyNote} role="alert">
          <p>Could not load this position: {reportQuery.error.message}</p>
          <Button size="sm" onClick={() => void reportQuery.refetch()}>
            Try again
          </Button>
        </div>
      ) : !report ? (
        <CandidateSkeleton />
      ) : myTurn ? (
        <>
          {savedMine.length > 0 && (
            <PanelSection title={savedMine.length > 1 ? 'Your moves' : 'Your move'}>
              {savedMine.map((move) => (
                <SavedMoveCard
                  key={move.uci}
                  move={move}
                  label={moveLabel(line.length, move.san)}
                  onContinue={() => go([...line, move.uci], true)}
                  onRemove={() => remove(move.uci, move.san)}
                  onToggleDisabled={() =>
                    moveAction.mutate(
                      { kind: 'disable', epd: report.epd, uci: move.uci, disabled: !move.disabled },
                      { onError: (error) => toast.show(error.message, { tone: 'danger' }) },
                    )
                  }
                  onSaveNote={(text) =>
                    moveAction.mutate(
                      { kind: 'note', epd: report.epd, uci: move.uci, text },
                      {
                        onSuccess: () => toast.show(text ? 'Note saved' : 'Note removed', { tone: 'success' }),
                        onError: (error) => toast.show(error.message, { tone: 'danger' }),
                      },
                    )
                  }
                  onHover={(hovering) => setHovered(hovering ? move.uci : undefined)}
                />
              ))}
            </PanelSection>
          )}
          {isGap && tools && (
            <div className={styles.gapCallout} data-needed={needed || undefined}>
              <div>
                <p className={styles.gapTitle}>{needed ? 'This position is a gap' : 'No move saved here'}</p>
                <p className={styles.gapText}>
                  {needed
                    ? 'Choose a move below, play one on the board, or let autofill pick one for you.'
                    : 'This position is rare at your coverage depth, so it is optional.'}
                </p>
              </div>
              {needed && (
                <Button size="sm" onClick={() => setAutofillOpen(true)}>
                  Autofill this gap
                </Button>
              )}
            </div>
          )}
          <PanelSection title={savedMine.length > 0 ? 'Change your move or add an alternative' : undefined}>
            <CandidateList
              key={key}
              candidates={candidates}
              showStats={showStats}
              currentOpening={openingName}
              onChoose={chooseOwnMove}
              onHover={(uci) => {
                setHovered(uci);
                if (uci) prefetch([...line, uci]);
              }}
            />
          </PanelSection>
          {report.pending && <p className={styles.streaming}>Loading statistics…</p>}
        </>
      ) : (
        <>
          {autoReplying && <p className={styles.streaming}>Playing the most likely reply…</p>}
          <ReplyList
            key={key}
            replies={report.candidates}
            statusOf={(reply) => replyStatus(reply, answered, incidence, threshold)}
            upcoming={autoReplying ? upcoming : undefined}
            currentOpening={openingName}
            onChoose={(uci) => go([...line, uci])}
            onHover={(uci) => {
              setHovered(uci);
              if (uci) prefetch([...line, uci]);
            }}
          />
          {report.pending && <p className={styles.streaming}>Loading statistics…</p>}
        </>
      )}
    </SidePanel>
  );

  return (
    <>
      <BoardLayout
        board={
          <Chessboard
            epd={epd}
            orientation={orientation}
            lastMove={line.at(-1)}
            arrows={arrows}
            animation={settings.animation}
            sound={settings.sound}
            onMove={onBoardMove}
          />
        }
        evalBar={
          engineOn ? (
            <EvalBar
              cp={score?.cp}
              mate={score?.mate}
              depth={useEngineScore ? engine.depth : report?.evaluation?.depth}
              thinking={useEngineScore && engine.thinking}
              orientation={orientation}
            />
          ) : undefined
        }
        underBoard={
          <div className={styles.under}>
            <MoveList
              sans={trailSans}
              currentPly={line.length}
              onSelectPly={(ply) => go(currentTrail.slice(0, ply))}
              openingName={openingName}
              eco={eco}
            />
            <div className={styles.toolbar}>
              <ToolButton
                onClick={stepBack}
                disabled={line.length === 0}
                icon="chevron-left"
                label="Previous move (←)"
              />
              <ToolButton onClick={stepForward} disabled={!canStepForward} icon="chevron-right" label="Next move (→)" />
              <span className={styles.toolDivider} aria-hidden />
              <ToolButton active={plansOn} onClick={() => setPlansOn(!plansOn)} icon="bulb">
                Plans
              </ToolButton>
              <ToolButton active={engineOn} onClick={() => setEngineOn(!engineOn)} icon="engine">
                Engine
              </ToolButton>
              <ToolButton onClick={() => setModelGamesOpen(true)} icon="book">
                Model games
              </ToolButton>
              <a
                className={styles.tool}
                href={`https://lichess.org/analysis/standard/${`${epd} 0 1`.replace(/ /g, '_')}`}
                target="_blank"
                rel="noreferrer"
              >
                Analyze
              </a>
              <ToolButton onClick={() => setFlipped(!flipped)} icon="flip" label="Flip board" />
            </div>
            {plansOn && <PlansList plans={plans.data} loading={plans.isLoading} side={side} />}
          </div>
        }
        panel={panel}
      />
      {tools && (
        <AutofillDialog
          open={autofillOpen}
          onClose={() => setAutofillOpen(false)}
          repertoireId={repertoireId}
          gapEpd={report?.epd ?? epd}
          target={line.length ? `after ${formatSanLine(played.map((move) => move.san))}` : 'from the start'}
        />
      )}
      {replacing && report && (
        <ReplaceMoveDialog
          line={line}
          newUci={replacing}
          saved={savedMine}
          tree={tree.data ?? []}
          onReplace={(oldUci) => void replaceOwnMove(oldUci, replacing)}
          onAddAlternative={() => {
            setReplacing(undefined);
            saveOwnMove(replacing);
          }}
          onCancel={() => setReplacing(undefined)}
        />
      )}
      {modelGamesOpen && (
        <Dialog
          open
          onClose={() => setModelGamesOpen(false)}
          variant="sheet"
          title="Model games"
          description="Master games that reached this position"
        >
          <Suspense fallback={null}>
            <ModelGamesPanel line={[...line]} orientation={orientation} onClose={() => setModelGamesOpen(false)} bare />
          </Suspense>
        </Dialog>
      )}
    </>
  );
}

function ToolButton({
  active,
  disabled,
  onClick,
  icon,
  label,
  children,
}: {
  readonly active?: boolean;
  readonly disabled?: boolean;
  readonly onClick: () => void;
  readonly icon: 'bulb' | 'engine' | 'book' | 'flip' | 'chevron-left' | 'chevron-right';
  readonly label?: string;
  readonly children?: ReactNode;
}) {
  return (
    <button
      type="button"
      className={styles.tool}
      aria-pressed={active}
      disabled={disabled}
      aria-label={label}
      title={label}
      onClick={onClick}
    >
      <Icon name={icon} size={16} />
      {children}
    </button>
  );
}

function boardArrows(input: {
  readonly plans: readonly { readonly from: string; readonly to: string }[];
  readonly saved: readonly string[];
  readonly hovered: string | undefined;
  readonly upcoming: string | undefined;
}): BoardArrow[] {
  const toArrow = (uci: string, brush: BoardArrow['brush']): BoardArrow => ({
    from: uci.slice(0, 2),
    to: uci.slice(2, 4),
    brush,
  });
  return [
    ...input.plans.slice(0, PLAN_ARROWS).map((plan) => ({ from: plan.from, to: plan.to, brush: 'blue' as const })),
    ...input.saved.filter((uci) => uci !== input.hovered).map((uci) => toArrow(uci, 'green')),
    ...(input.upcoming ? [toArrow(input.upcoming, 'amber')] : []),
    ...(input.hovered ? [toArrow(input.hovered, 'amber')] : []),
  ];
}
