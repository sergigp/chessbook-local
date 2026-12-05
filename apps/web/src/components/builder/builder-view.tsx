import { lazy, Suspense, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { START_EPD } from '@chessbook/domain/chess/epd';
import { playLine, sideToMove } from '@chessbook/domain/chess/position';
import { opposite, type Side } from '@chessbook/domain/chess/side';
import type { Uci } from '@chessbook/domain/chess/uci';
import type { Gap } from '@chessbook/domain/repertoire/gap';
import { routes } from '../../routes';
import { useSettings } from '../../queries/settings';
import { BoardLayout } from '../board/board-layout';
import { ModeBanner } from '../board/mode-banner';
import { SidePanel } from '../board/side-panel';
import { Chessboard } from '../board/chessboard';
import { EvalBar } from '../board/eval-bar';
import { MoveList } from '../board/move-list';
import { useBoardNavigation } from '../../hooks/use-board-navigation';
import { useStockfish } from '../../hooks/use-stockfish';
import { AutofillDialog } from '../repertoire/autofill-dialog';
import { Dialog } from '../ui/dialog';
import { moveLabel } from '../../lib/move-notation';
import { formatIncidence } from '../../lib/percent';
import { lineKey } from '../../lib/line-param';
import { useRepertoireTree } from '../../queries/repertoires';
import { useStoredFlag } from '../../hooks/use-stored-flag';
import { Button } from '../ui/button';
import { Icon } from '../ui/icon';
import { PanelSection } from '../ui/panel-section';
import { useToast } from '../../hooks/use-toast';
import { Toggle } from '../ui/toggle';
import { chooseAutoReply } from '../../lib/auto-reply';
import { builderArrows } from '../../lib/builder-arrows';
import { autofillTarget, gapCallout, isPositionNeeded } from '../../lib/builder-gap';
import { builderSubtitle, builderTitle } from '../../lib/builder-heading';
import { builderMoves } from '../../lib/builder-moves';
import { lichessAnalysisUrl } from '../../lib/lichess-analysis';
import { removedMovesMessage } from '../../lib/move-removal';
import { useAutoReply } from '../../hooks/use-auto-reply';
import { useRecordBrowserEvaluation } from '../../hooks/use-record-browser-evaluation';
import { nextTrail } from '../../lib/move-trail';
import { answeredReplies } from '../../lib/repertoire-tree';
import { replaceMove } from '../../lib/replace-move';
import { replyStatus } from '../../lib/reply-status';
import { lineEndAdvice, lineEndedNote } from '../../lib/line-end';
import { LineEndCallout } from './line-end-callout';
import { ReplaceMoveDialog } from './replace-move-dialog';
import { CandidateList } from './candidate-list';
import { CandidateSkeleton } from './candidate-skeleton';
import { PlansList } from './plans-list';
import { ReplyList } from './reply-list';
import { SavedMoveCard } from './saved-move-card';
import { ToolButton } from './tool-button';
import {
  useMoveAction,
  usePlans,
  usePositionReport,
  usePrefetchReport,
  useRestoreMove,
  useSaveLine,
} from '../../queries/positions';
import styles from './builder.module.css';

const ModelGamesPanel = lazy(() =>
  import('../model-games/model-games-panel').then((module) => ({ default: module.ModelGamesPanel })),
);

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
  const sans = played.map((move) => move.san);

  const [trail, setTrail] = useState<readonly Uci[]>(line);
  const currentTrail = nextTrail(trail, line);
  if (currentTrail !== trail) setTrail(currentTrail);
  const trailSans = (playLine([...currentTrail]) ?? []).map((move) => move.san);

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
  const lineEnd = report?.lineEnd;
  const advice = lineEnd && report && lineEndAdvice(lineEnd, side, report.epd);
  const plans = usePlans(line, side, plansOn || advice !== undefined);
  const prefetch = usePrefetchReport(repertoireId);
  const saveLine = useSaveLine(repertoireId);
  const moveAction = useMoveAction(repertoireId, line);
  const restoreMove = useRestoreMove();

  const engine = useStockfish(epd, { enabled: engineOn });
  useRecordBrowserEvaluation(epd, report, engine);

  const { savedMine, enabledSaved, savedUcis, candidates } = builderMoves(report, myTurn);
  const incidence = report?.incidence;
  const lineEnded = lineEnd !== undefined;
  const upcoming =
    !myTurn && report ? chooseAutoReply(report.candidates, answered, incidence, threshold, lineEnded) : undefined;
  const { autoReplying, armFor } = useAutoReply(line, upcoming, onNavigate);

  const go = (next: Uci[], autoReply = false) => {
    setHovered(undefined);
    armFor(autoReply ? next : undefined);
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
          toast.show(removedMovesMessage(san, removed), {
            duration: 6000,
            action: undoToken
              ? {
                  label: 'Undo',
                  onClick: () =>
                    restoreMove.mutate(
                      { repertoireId, token: undoToken },
                      {
                        onError: (error) => toast.show(error.message, { tone: 'danger' }),
                      },
                    ),
                }
              : undefined,
          }),
        onError: (error) => toast.show(error.message, { tone: 'danger' }),
      },
    );

  const arrows = builderArrows({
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
  const callout = gapCallout(isPositionNeeded(incidence, threshold));
  const atBiggestGap = biggestGap !== undefined && lineKey(biggestGap.line) === key;
  const orientation: Side = flipped ? opposite(side) : side;

  const title = props.title ?? builderTitle(myTurn, lastSan, lastIndex);
  const subtitle = builderSubtitle(incidence, openingName, sans);

  const stepBack = () => go(currentTrail.slice(0, line.length - 1));
  const stepForward = () => {
    if (line.length < currentTrail.length) go(currentTrail.slice(0, line.length + 1));
    else if (nextMove) go([...line, nextMove], myTurn);
  };
  const canStepForward = line.length < currentTrail.length || nextMove !== undefined;

  const lineEndCallout = advice ? (
    <LineEndCallout advice={advice} plans={plans.data} plansLoading={plans.isLoading} side={side} />
  ) : (
    lineEnd && <p className={styles.lineEndedNote}>{lineEndedNote(lineEnd, side, sans)}</p>
  );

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
          {lineEndCallout}
          {isGap && tools && !lineEnd && (
            <div className={styles.gapCallout} data-needed={callout.autofill || undefined}>
              <div>
                <p className={styles.gapTitle}>{callout.title}</p>
                <p className={styles.gapText}>{callout.text}</p>
              </div>
              {callout.autofill && (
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
          {lineEndCallout}
          {autoReplying && <p className={styles.streaming}>Playing the most likely reply…</p>}
          <ReplyList
            key={key}
            replies={report.candidates}
            statusOf={(reply) => replyStatus(reply, answered, incidence, threshold, lineEnded)}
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
              <a className={styles.tool} href={lichessAnalysisUrl(epd)} target="_blank" rel="noreferrer">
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
          target={autofillTarget(sans)}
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
