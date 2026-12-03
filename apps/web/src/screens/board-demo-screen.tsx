import { useEffect, useMemo, useState } from 'react';
import { START_EPD, type Epd } from '@chessbook/domain/chess/epd';
import { playLine, sideToMove } from '@chessbook/domain/chess/position';
import type { Uci } from '@chessbook/domain/chess/uci';
import type { Badge as MoveBadgeKind } from '@chessbook/domain/explorer/badge';
import type { Results } from '@chessbook/domain/explorer/results';
import { Breadcrumb } from '../components/breadcrumb';
import { routes } from '../routes';
import { useSettings } from '../queries/settings';
import { Badge } from '../components/ui/badge';
import { MoveBadge } from '../components/ui/move-badge';
import { Button } from '../components/ui/button';
import { Dialog } from '../components/ui/dialog';
import { EmptyState } from '../components/ui/empty-state';
import { Icon } from '../components/ui/icon';
import { ListRow } from '../components/ui/list-row';
import { RowList } from '../components/ui/row-list';
import { NumberStepper } from '../components/ui/number-stepper';
import { Card } from '../components/ui/card';
import { PanelSection } from '../components/ui/panel-section';
import { ProgressBar } from '../components/ui/progress-bar';
import { Skeleton } from '../components/ui/skeleton';
import { Tabs } from '../components/ui/tabs';
import { Segmented } from '../components/ui/segmented';
import { useToast } from '../hooks/use-toast';
import { Toggle } from '../components/ui/toggle';
import { Tooltip } from '../components/ui/tooltip';
import { WdlBar } from '../components/ui/wdl-bar';
import { BoardLayout } from '../components/board/board-layout';
import { SidePanel } from '../components/board/side-panel';
import { Chessboard, type BoardArrow, type RejectedMove } from '../components/board/chessboard';
import { EvalBar } from '../components/board/eval-bar';
import { MoveList } from '../components/board/move-list';
import { playSound, setSoundEnabled } from '../adapters/sounds';
import { useBoardNavigation } from '../hooks/use-board-navigation';
import { useStockfish } from '../hooks/use-stockfish';
import { useSteppedLine } from '../hooks/use-stepped-line';

const ITALIAN = ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5', 'c2c3', 'g8f6', 'd2d4', 'e5d4', 'c3d4'] as Uci[];
const PROMOTION_EPD = '8/P6k/8/8/8/8/6p1/K7 w - -' as Epd;

const CANDIDATES: readonly {
  san: string;
  name: string;
  share: number;
  peer: Results;
  badges: MoveBadgeKind[];
  saved?: boolean;
}[] = [
  {
    san: 'Nc6',
    name: "King's Knight Opening: Normal Variation",
    share: 0.71,
    peer: { white: 480, draws: 60, black: 460 },
    badges: [],
    saved: true,
  },
  {
    san: 'd6',
    name: 'Philidor Defense',
    share: 0.12,
    peer: { white: 530, draws: 50, black: 420 },
    badges: ['dubious'],
  },
  {
    san: 'Nf6',
    name: 'Russian Game',
    share: 0.09,
    peer: { white: 440, draws: 90, black: 470 },
    badges: ['hidden-gem'],
  },
  { san: 'f6', name: 'Damiano Defense', share: 0.01, peer: { white: 690, draws: 30, black: 280 }, badges: ['mistake'] },
];

type Mode = 'free' | 'drill';

/** `/dev/board`: every board and UI-kit component in action, for review. */
export function BoardDemoScreen() {
  const toast = useToast();
  const [mode, setMode] = useState<Mode>('free');
  const [start, setStart] = useState<Epd>(START_EPD);
  const [line, setLine] = useState<readonly Uci[]>([]);
  const [viewPly, setViewPly] = useState<number | undefined>(undefined);
  const [orientation, setOrientation] = useState<'white' | 'black'>('white');
  const [engineOn, setEngineOn] = useState(true);
  const [arrowsOn, setArrowsOn] = useState(true);
  const [soundOn, setSoundOn] = useState(true);
  const [rejected, setRejected] = useState<RejectedMove | undefined>(undefined);
  const [score, setScore] = useState({ correct: 0, wrong: 0 });
  const { settings } = useSettings();

  // The Sound toggle mutes the app-wide player for the demo only: hand it back to the `sound` setting on leaving.
  useEffect(() => () => setSoundEnabled(settings.sound), [settings.sound]);

  const { line: shown, animating } = useSteppedLine(line);
  const ply = Math.min(viewPly ?? shown.length, shown.length);
  const played = useMemo(() => playLine([...shown], start) ?? [], [shown, start]);
  const epd = ply === 0 ? start : (played[ply - 1]?.epdAfter ?? start);
  const evaluation = useStockfish(epd, { enabled: engineOn });
  const drillTurn = mode === 'drill' && ply === line.length && sideToMove(epd) === 'white' && !animating;

  useBoardNavigation({ ply, maxPly: shown.length, onNavigate: (next) => setViewPly(next) });

  const arrows: BoardArrow[] = [
    ...(arrowsOn && ply === 0 && start === START_EPD
      ? [
          { from: 'e2', to: 'e4', brush: 'green' as const },
          { from: 'd2', to: 'd4', brush: 'amber' as const },
          { from: 'g1', to: 'f3', brush: 'blue' as const },
          { from: 'f2', to: 'f4', brush: 'red' as const },
        ]
      : []),
    ...(arrowsOn && engineOn && evaluation.bestUci
      ? [{ from: evaluation.bestUci.slice(0, 2), to: evaluation.bestUci.slice(2, 4), brush: 'blue' as const }]
      : []),
  ];

  const onMove = (uci: Uci) => {
    if (mode === 'drill') {
      const expected = ITALIAN[line.length];
      if (uci !== expected) {
        setRejected({ uci, key: Date.now() });
        setScore((current) => ({ ...current, wrong: current.wrong + 1 }));
        playSound('wrong');
        return;
      }
      const reply = ITALIAN[line.length + 1];
      setLine([...line, uci, ...(reply ? [reply] : [])]);
      setScore((current) => ({ ...current, correct: current.correct + 1 }));
      playSound(line.length + 2 >= ITALIAN.length ? 'session-complete' : 'correct');
      return;
    }
    setLine([...line.slice(0, ply), uci]);
    setViewPly(undefined);
  };

  const reset = (from: Epd = START_EPD) => {
    setStart(from);
    setLine([]);
    setViewPly(undefined);
    setRejected(undefined);
  };

  const animateItalian = () => {
    reset();
    setMode('free');
    setTimeout(() => setLine(ITALIAN), 60);
  };

  const showWrongMove = () => setRejected({ uci: sideToMove(epd) === 'white' ? 'h2h4' : 'h7h5', key: Date.now() });

  return (
    <>
      <Breadcrumb items={[{ label: 'Home', to: routes.home() }, { label: 'Board kit' }]} />
      <BoardLayout
        board={
          <Chessboard
            epd={epd}
            orientation={orientation}
            movableColor={mode === 'drill' ? (drillTurn ? 'white' : 'none') : undefined}
            lastMove={ply > 0 ? shown[ply - 1] : undefined}
            arrows={arrows}
            onMove={onMove}
            rejectedMove={rejected}
            onRejectionEnd={() => setRejected(undefined)}
          />
        }
        evalBar={
          engineOn ? (
            <EvalBar
              cp={evaluation.cp}
              mate={evaluation.mate}
              depth={evaluation.depth}
              thinking={evaluation.thinking}
              orientation={orientation}
            />
          ) : undefined
        }
        underBoard={
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <MoveList
              sans={played.map((move) => move.san)}
              currentPly={ply}
              onSelectPly={setViewPly}
              placeholder={drillTurn}
              openingName={start === START_EPD ? openingNameFor(ply) : 'Promotion test'}
              eco={start === START_EPD && ply >= 5 ? 'C50' : undefined}
            />
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <Button size="sm" variant="ghost" onClick={() => setViewPly(0)} aria-label="First move">
                «
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setViewPly(Math.max(0, ply - 1))} aria-label="Previous">
                <Icon name="chevron-left" size={16} />
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setViewPly(Math.min(shown.length, ply + 1))}
                aria-label="Next"
              >
                <Icon name="chevron-right" size={16} />
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setViewPly(undefined)} aria-label="Last move">
                »
              </Button>
              <span style={{ flex: 1 }} />
              <Tooltip
                content={`Depth ${evaluation.depth}${evaluation.pv ? ` · ${evaluation.pv.slice(0, 4).join(' ')}` : ''}`}
              >
                <Badge tone="info" icon={<Icon name="engine" size={12} />}>
                  {evaluation.available
                    ? evaluation.thinking
                      ? 'Thinking…'
                      : `Depth ${evaluation.depth}`
                    : 'No engine'}
                </Badge>
              </Tooltip>
            </div>
          </div>
        }
        panel={
          <SidePanel
            title="Board kit"
            subtitle="Components the screens are built from"
            backTo={routes.home()}
            actions={
              <Button size="sm" variant="ghost" icon={<Icon name="flip" size={16} />} onClick={flip(setOrientation)}>
                Flip
              </Button>
            }
            footer={
              <>
                <Button variant="primary" block onClick={animateItalian}>
                  Animate the Italian
                </Button>
                <Button onClick={() => reset()}>Reset</Button>
              </>
            }
          >
            <PanelSection title="Board">
              <Segmented
                label="Mode"
                options={[
                  { id: 'free', label: 'Free play' },
                  { id: 'drill', label: 'Drill the Italian' },
                ]}
                value={mode}
                onChange={(next) => {
                  setMode(next);
                  reset();
                  setScore({ correct: 0, wrong: 0 });
                }}
              />
              {mode === 'drill' && (
                <p style={{ color: 'var(--text-muted)' }}>
                  Play White&apos;s moves of the Italian. Wrong moves flash red and are taken back.{' '}
                  <Badge tone="success">✓ {score.correct}</Badge> <Badge tone="danger">✗ {score.wrong}</Badge>
                </p>
              )}
              <Toggle
                checked={engineOn}
                onChange={setEngineOn}
                label="Engine"
                description="Stockfish 19 lite, in your browser"
              />
              <Toggle
                checked={arrowsOn}
                onChange={setArrowsOn}
                label="Arrows"
                description="Sample plans + engine best move"
              />
              <Toggle
                checked={soundOn}
                onChange={(on) => {
                  setSoundOn(on);
                  setSoundEnabled(on);
                }}
                label="Sound"
              />
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <Button size="sm" onClick={showWrongMove}>
                  Show a wrong move
                </Button>
                <Button size="sm" onClick={() => reset(PROMOTION_EPD)}>
                  Promotion test
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<Icon name="sound" size={14} />}
                  onClick={() => playSound('correct')}
                >
                  Correct
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<Icon name="sound" size={14} />}
                  onClick={() => playSound('wrong')}
                >
                  Wrong
                </Button>
              </div>
            </PanelSection>

            <PanelSection title="Choose a response to 1…e5" actions={<Badge>Peer results</Badge>}>
              <RowList label="Candidate moves">
                {CANDIDATES.map((candidate) => (
                  <ListRow
                    key={candidate.san}
                    title={
                      <span style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                        {candidate.san}
                        {candidate.badges.map((badge) => (
                          <MoveBadge key={badge} badge={badge} />
                        ))}
                      </span>
                    }
                    description={candidate.name}
                    selected={candidate.saved}
                    meta={
                      <>
                        <span style={{ width: 34, textAlign: 'right' }}>{Math.round(candidate.share * 100)}%</span>
                        <span style={{ width: 120 }}>
                          <WdlBar results={candidate.peer} />
                        </span>
                      </>
                    }
                    onClick={() =>
                      toast.show(`${candidate.san} saved to your repertoire`, {
                        tone: 'success',
                        action: { label: 'Undo', onClick: () => toast.show('Removed') },
                      })
                    }
                  />
                ))}
              </RowList>
            </PanelSection>

            <DemoKit />
          </SidePanel>
        }
      />
    </>
  );
}

/** The rest of the UI kit, below the board controls. */
function DemoKit() {
  const toast = useToast();
  const [tab, setTab] = useState<'build' | 'browse' | 'settings'>('build');
  const [weights, setWeights] = useState({ effectiveness: 2, soundness: 2, learnability: 2 });
  const [dialog, setDialog] = useState<'dialog' | 'sheet' | undefined>(undefined);
  const left = 6 - weights.effectiveness - weights.soundness - weights.learnability;
  const stepper = (key: keyof typeof weights, label: string, description: string) => (
    <NumberStepper
      label={label}
      description={description}
      value={weights[key]}
      min={0}
      max={6}
      pips
      canIncrement={left > 0}
      onChange={(value) => setWeights({ ...weights, [key]: value })}
    />
  );
  return (
    <>
      <PanelSection title="Progress">
        <ProgressBar value={0.03} label="Complete" />
        <ProgressBar value={0.42} label="Mastered" tone="success" />
        <ProgressBar value={7 / 10} label="Daily goal" valueLabel="7 / 10" size="sm" />
        <WdlBar results={{ white: 0, draws: 0, black: 0 }} />
        <WdlBar results={{ white: 55, draws: 10, black: 35 }} size="sm" />
      </PanelSection>

      <PanelSection
        title="Autofill this gap"
        actions={<Badge tone={left === 0 ? 'success' : 'accent'}>{left} points left</Badge>}
      >
        <Card tone="inset">
          {stepper('effectiveness', 'Effectiveness', 'More wins')}
          {stepper('soundness', 'Soundness', 'Less risk')}
          {stepper('learnability', 'Learnability', 'More intuitive moves')}
        </Card>
      </PanelSection>

      <PanelSection title="Navigation">
        <Tabs
          items={[
            { id: 'build', label: 'Build' },
            { id: 'browse', label: 'Browse', count: 42 },
            { id: 'settings', label: 'Settings' },
          ]}
          value={tab}
          onChange={setTab}
        />
        <RowList>
          <ListRow
            title="White openings"
            description="3% complete · 12 due"
            leading={<SideSwatch side="white" />}
            to={routes.boardDemo()}
          />
          <ListRow
            title="Black openings"
            description="Not started"
            leading={<SideSwatch side="black" />}
            meta={<Badge>New</Badge>}
            onClick={() => undefined}
          />
          <ListRow title="Read-only row" description="No action" meta="1 in 150" />
        </RowList>
      </PanelSection>

      <PanelSection title="Buttons and badges">
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <Button variant="primary">Primary</Button>
          <Button>Secondary</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="danger" size="sm">
            Delete
          </Button>
          <Button loading>Saving</Button>
          <Button disabled>Disabled</Button>
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          <MoveBadge badge="dubious" />
          <MoveBadge badge="mistake" />
          <MoveBadge badge="hidden-gem" />
          <Badge tone="accent">12 due</Badge>
          <Badge tone="success" icon={<Icon name="flame" size={12} />}>
            4 day streak
          </Badge>
          <Badge tone="info">Masters 34%</Badge>
        </div>
      </PanelSection>

      <PanelSection title="Overlays">
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Button size="sm" onClick={() => setDialog('dialog')}>
            Open dialog
          </Button>
          <Button size="sm" onClick={() => setDialog('sheet')}>
            Open sheet
          </Button>
          <Button
            size="sm"
            onClick={() => toast.show('Could not reach Lichess. Showing cached stats.', { tone: 'danger' })}
          >
            Error toast
          </Button>
        </div>
        <Dialog
          open={dialog !== undefined}
          variant={dialog}
          onClose={() => setDialog(undefined)}
          title={dialog === 'sheet' ? 'Model games' : 'Remove autofilled moves?'}
          description={dialog === 'sheet' ? 'Master games through this position' : 'Moves you added yourself are kept.'}
          footer={
            <>
              <Button onClick={() => setDialog(undefined)}>Cancel</Button>
              <Button variant={dialog === 'sheet' ? 'primary' : 'danger'} onClick={() => setDialog(undefined)}>
                {dialog === 'sheet' ? 'Open game' : 'Remove 18 moves'}
              </Button>
            </>
          }
        >
          {dialog === 'sheet' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <Skeleton height={52} shape="block" />
              <Skeleton height={52} shape="block" />
              <Skeleton width="60%" />
            </div>
          ) : (
            <p style={{ color: 'var(--text-muted)' }}>Your coverage drops back to what you built by hand.</p>
          )}
        </Dialog>
      </PanelSection>

      <PanelSection title="Loading and empty">
        <Skeleton width="70%" />
        <Skeleton width="45%" />
        <EmptyState
          icon={<Icon name="book" />}
          title="No games synced"
          description="Add your Lichess or Chess.com username to check your games against your repertoire."
          action={<Button variant="primary">Open settings</Button>}
        />
      </PanelSection>
    </>
  );
}

function SideSwatch({ side }: { readonly side: 'white' | 'black' }) {
  return (
    <span
      style={{
        width: 18,
        height: 18,
        borderRadius: 4,
        background: side === 'white' ? 'var(--white-bar)' : 'var(--black-bar)',
        boxShadow: 'inset 0 0 0 1px var(--border-strong)',
      }}
    />
  );
}

function flip(set: (update: (side: 'white' | 'black') => 'white' | 'black') => void) {
  return () => set((side) => (side === 'white' ? 'black' : 'white'));
}

function openingNameFor(ply: number): string | undefined {
  if (ply === 0) return undefined;
  if (ply < 3) return "King's Pawn Game";
  if (ply < 5) return "King's Knight Opening";
  if (ply < 6) return 'Italian Game';
  return 'Italian Game: Giuoco Piano';
}
