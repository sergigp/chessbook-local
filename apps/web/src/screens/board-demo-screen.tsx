import { useEffect, useMemo, useState } from 'react';
import { START_EPD, type Epd } from '@chessbook/domain/chess/epd';
import { playLine, sideToMove } from '@chessbook/domain/chess/position';
import type { Uci } from '@chessbook/domain/chess/uci';
import type { Badge as MoveBadgeKind } from '@chessbook/domain/explorer/badge';
import type { Results } from '@chessbook/domain/explorer/results';
import { DemoKit } from '../components/board-demo/demo-kit';
import { Breadcrumb } from '../components/breadcrumb';
import { routes } from '../routes';
import { useSettings } from '../queries/settings';
import { Badge } from '../components/ui/badge';
import { MoveBadge } from '../components/ui/move-badge';
import { Button } from '../components/ui/button';
import { Icon } from '../components/ui/icon';
import { ListRow } from '../components/ui/list-row';
import { RowList } from '../components/ui/row-list';
import { PanelSection } from '../components/ui/panel-section';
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
import styles from './board-demo-screen.module.css';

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
          <div className={styles.under}>
            <MoveList
              sans={played.map((move) => move.san)}
              currentPly={ply}
              onSelectPly={setViewPly}
              placeholder={drillTurn}
              openingName={start === START_EPD ? openingNameFor(ply) : 'Promotion test'}
              eco={start === START_EPD && ply >= 5 ? 'C50' : undefined}
            />
            <div className={styles.navigation}>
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
              <span className={styles.spacer} />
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
                <p className={styles.muted}>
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
              <div className={styles.buttons}>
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
                      <span className={styles.candidateTitle}>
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
                        <span className={styles.share}>{Math.round(candidate.share * 100)}%</span>
                        <span className={styles.results}>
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
