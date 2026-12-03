import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { epdAfterLine, playLine } from '@chessbook/domain/chess/position';
import type { Side } from '@chessbook/domain/chess/side';
import type { Uci } from '@chessbook/domain/chess/uci';
import { GameReviewItem } from '@chessbook/domain/games/game-review-item';
import { OpeningPerformance } from '@chessbook/domain/games/opening-performance';
import { SyncReport } from '@chessbook/domain/games/sync-report';
import { api, ApiError, unwrap } from '../api/http';
import { Breadcrumb } from '../components/breadcrumb';
import { queryKeys } from '../queries/query-keys';
import { routes } from '../routes';
import { useSettings } from '../queries/settings';
import { BoardLayout, SidePanel } from '../components/board/board-layout';
import { Chessboard, type BoardArrow } from '../components/board/chessboard';
import { MoveList } from '../components/board/move-list';
import { Badge } from '../components/ui/badge';
import { Dialog } from '../components/ui/dialog';
import { ModelGamesPanel } from '../components/model-games/model-games-panel';
import { Button } from '../components/ui/button';
import { EmptyState } from '../components/ui/empty-state';
import { Icon } from '../components/ui/icon';
import { ListRow, RowList } from '../components/ui/list-row';
import { Skeleton } from '../components/ui/skeleton';
import { Tabs } from '../components/ui/tabs';
import { useToast } from '../components/ui/toast';
import {
  formatIncidence,
  toGapRows,
  toMistakeRows,
  toPerformanceRows,
  type GapRow,
  type MistakeRow,
  type PerformanceRow,
} from '../lib/game-review-rows';
import styles from './games-screen.module.css';
import { syncMessage } from '../lib/sync-message';

type GamesTab = 'mistakes' | 'gaps' | 'performance';

/** What the board shows for the selected row. */
interface BoardView {
  readonly line: readonly Uci[];
  readonly orientation: Side;
  readonly arrows: readonly BoardArrow[];
  readonly openingName?: string;
}

/** `/games`: sync my online games and review where they left my repertoire. */
export function GamesScreen() {
  const { settings, loaded } = useSettings();
  const [tab, setTab] = useState<GamesTab>('mistakes');
  const [selectedId, setSelectedId] = useState<string | undefined>(undefined);
  const review = useQuery({
    queryKey: queryKeys.gamesReview(),
    queryFn: async () => GameReviewItem.array().parse(await unwrap(api.api.games.review.$get({ query: {} }))),
  });
  const performance = useQuery({
    queryKey: queryKeys.gamesPerformance(),
    queryFn: async () => OpeningPerformance.array().parse(await unwrap(api.api.games.performance.$get())),
  });
  const sync = useSync();

  const now = useMemo(() => new Date(), []);
  const mistakes = useMemo(() => toMistakeRows(review.data ?? [], now), [review.data, now]);
  const gaps = useMemo(() => toGapRows(review.data ?? []), [review.data]);
  const performanceRows = useMemo(() => toPerformanceRows(performance.data ?? []), [performance.data]);

  const selected = selectedRow(tab, selectedId, mistakes, gaps, performanceRows);
  const view = boardViewOf(selected);
  const usernames = [
    settings.lichessUsername && `${settings.lichessUsername} on Lichess`,
    settings.chesscomUsername && `${settings.chesscomUsername} on Chess.com`,
  ].filter(Boolean);
  const connected = usernames.length > 0;

  const changeTab = (next: GamesTab) => {
    setTab(next);
    setSelectedId(undefined);
  };

  return (
    <>
      <Breadcrumb items={[{ label: 'Home', to: routes.home() }, { label: 'Games' }]} />
      <BoardLayout
        board={
          <Chessboard
            epd={epdAfterLine([...view.line]) ?? ''}
            orientation={view.orientation}
            movableColor="none"
            lastMove={view.line.at(-1)}
            arrows={view.arrows}
            animation={settings.animation}
            sound={false}
          />
        }
        underBoard={<SelectedDetails selected={selected} view={view} />}
        panel={
          <SidePanel
            title="Review your games"
            subtitle={loaded ? (connected ? usernames.join(', ') : 'No accounts connected') : undefined}
            backTo={routes.home()}
            actions={
              connected && (
                <Button
                  size="sm"
                  variant="primary"
                  icon={<SyncIcon spinning={sync.isPending} />}
                  loading={sync.isPending}
                  onClick={() => sync.mutate()}
                >
                  {sync.isPending ? 'Syncing…' : 'Sync games'}
                </Button>
              )
            }
          >
            {loaded && !connected ? (
              <EmptyState
                icon={<Icon name="book" size={28} />}
                title="Connect your accounts"
                description="Add your Lichess or Chess.com username in Settings. Your recent games are then checked against your repertoires."
                action={
                  <Link to={routes.settings()} className={styles.linkButton}>
                    Open settings
                  </Link>
                }
              />
            ) : (
              <div className={styles.body}>
                <Tabs
                  label="Game review"
                  value={tab}
                  onChange={changeTab}
                  items={[
                    { id: 'mistakes', label: 'Mistakes', count: review.data ? mistakes.length : undefined },
                    { id: 'gaps', label: 'Gaps', count: review.data ? gaps.length : undefined },
                    { id: 'performance', label: 'Performance' },
                  ]}
                />
                {tab === 'mistakes' && (
                  <MistakesTab
                    rows={mistakes}
                    loading={review.isPending}
                    error={review.error?.message}
                    selectedId={selected?.row.id}
                    onSelect={setSelectedId}
                    onSync={() => sync.mutate()}
                  />
                )}
                {tab === 'gaps' && (
                  <GapsTab
                    rows={gaps}
                    loading={review.isPending}
                    error={review.error?.message}
                    selectedId={selected?.row.id}
                    onSelect={setSelectedId}
                  />
                )}
                {tab === 'performance' && (
                  <PerformanceTab
                    rows={performanceRows}
                    loading={performance.isPending}
                    error={performance.error?.message}
                    selectedId={selected?.row.id}
                    onSelect={setSelectedId}
                  />
                )}
              </div>
            )}
          </SidePanel>
        }
      />
    </>
  );
}

function MistakesTab(props: {
  readonly rows: readonly MistakeRow[];
  readonly loading: boolean;
  readonly error?: string | undefined;
  readonly selectedId?: string;
  readonly onSelect: (id: string) => void;
  readonly onSync: () => void;
}) {
  if (props.loading) return <ListSkeleton />;
  if (props.error !== undefined) return <LoadError message={props.error} />;
  return (
    <>
      <div className={styles.intro}>
        <div>
          <h3 className={styles.introTitle}>Correct your opening mistakes</h3>
          <p className={styles.introText}>
            Games where you left your repertoire. Each move you missed is due for practice now.
          </p>
        </div>
        {props.rows.length > 0 && (
          <Link to={routes.practice({ all: true })} className={styles.linkButton}>
            Practice these
          </Link>
        )}
      </div>
      {props.rows.length === 0 ? (
        <EmptyState
          title="No opening mistakes found"
          description="Sync your games to check them against your repertoires. Games where you played your prepared moves don’t show up here."
          action={
            <Button size="sm" onClick={props.onSync}>
              Sync games
            </Button>
          }
        />
      ) : (
        <RowList label="Mistakes">
          {props.rows.map((row) => (
            <ListRow
              key={row.id}
              leading={<SideSwatch side={row.item.mySide} />}
              title={row.title}
              description={row.description}
              meta={
                <span className={styles.meta}>
                  <ResultBadge result={row.result} />
                  <span className={styles.date}>{row.date}</span>
                </span>
              }
              selected={row.id === props.selectedId}
              onClick={() => props.onSelect(row.id)}
            />
          ))}
        </RowList>
      )}
    </>
  );
}

function GapsTab(props: {
  readonly rows: readonly GapRow[];
  readonly loading: boolean;
  readonly error?: string | undefined;
  readonly selectedId?: string;
  readonly onSelect: (id: string) => void;
}) {
  if (props.loading) return <ListSkeleton />;
  if (props.error !== undefined) return <LoadError message={props.error} />;
  return (
    <>
      <div className={styles.intro}>
        <div>
          <h3 className={styles.introTitle}>Fill the gaps your opponents found</h3>
          <p className={styles.introText}>
            Moves your opponents played often enough to prepare for, where your repertoire has no answer yet.
          </p>
        </div>
      </div>
      {props.rows.length === 0 ? (
        <EmptyState
          title="No gaps found"
          description="Every common move your opponents played has an answer in your repertoire."
        />
      ) : (
        <RowList label="Gaps">
          {props.rows.map((row) => (
            <ListRow
              key={row.id}
              leading={<SideSwatch side={row.mySide} />}
              title={row.lineSan}
              description={[
                row.openingName,
                `${row.games} ${row.games === 1 ? 'game' : 'games'}`,
                formatIncidence(row.incidence) && `${formatIncidence(row.incidence)} of games`,
              ]
                .filter(Boolean)
                .join(', ')}
              selected={row.id === props.selectedId}
              onClick={() => props.onSelect(row.id)}
            />
          ))}
        </RowList>
      )}
    </>
  );
}

function PerformanceTab(props: {
  readonly rows: readonly PerformanceRow[];
  readonly loading: boolean;
  readonly error?: string | undefined;
  readonly selectedId?: string;
  readonly onSelect: (id: string) => void;
}) {
  if (props.loading) return <ListSkeleton />;
  if (props.error !== undefined) return <LoadError message={props.error} />;
  return (
    <>
      <div className={styles.intro}>
        <div>
          <h3 className={styles.introTitle}>View performance by opening</h3>
          <p className={styles.introText}>Your results in the lines of your repertoire you reached most often.</p>
        </div>
      </div>
      {props.rows.length === 0 ? (
        <EmptyState
          title="Not enough games yet"
          description="A line shows up here once at least three of your synced games followed it."
        />
      ) : (
        <ol className={styles.performance} aria-label="Performance by opening">
          {props.rows.map((row) => (
            <li key={row.id}>
              <button
                type="button"
                className={styles.performanceRow}
                aria-pressed={row.id === props.selectedId}
                onClick={() => props.onSelect(row.id)}
              >
                <span className={styles.performanceHead}>
                  <SideSwatch side={row.side} />
                  <span className={styles.performanceName}>{row.name}</span>
                  <span className={styles.performanceGames}>
                    {row.games} {row.games === 1 ? 'game' : 'games'}
                  </span>
                </span>
                <span className={styles.performanceLine}>{row.lineSan}</span>
                <span className={styles.performanceStats}>
                  <ResultsBar wins={row.wins} draws={row.draws} losses={row.losses} />
                  <span className={styles.score} data-tone={scoreTone(row.score)}>
                    {Math.round(row.score * 100)}%
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ol>
      )}
    </>
  );
}

type Selected =
  | { readonly kind: 'mistake'; readonly row: MistakeRow }
  | { readonly kind: 'gap'; readonly row: GapRow }
  | { readonly kind: 'performance'; readonly row: PerformanceRow };

function SelectedDetails({ selected, view }: { readonly selected?: Selected; readonly view: BoardView }) {
  const navigate = useNavigate();
  const [modelGamesOpen, setModelGamesOpen] = useState(false);
  const sans = useMemo(() => sansOf(view.line), [view.line]);
  if (!selected) return <p className={styles.hint}>Select a game or line to see it on the board.</p>;
  return (
    <div className={styles.details}>
      <div className={styles.detailsHead}>
        <MoveList sans={sans} currentPly={sans.length} openingName={view.openingName} />
        <Button size="sm" variant="ghost" icon={<Icon name="book" size={14} />} onClick={() => setModelGamesOpen(true)}>
          Model games
        </Button>
      </div>
      <Dialog
        open={modelGamesOpen}
        onClose={() => setModelGamesOpen(false)}
        variant="sheet"
        title="Model games"
        description="Master games that reached this position"
      >
        <ModelGamesPanel
          line={view.line}
          orientation={view.orientation}
          onClose={() => setModelGamesOpen(false)}
          bare
        />
      </Dialog>
      {selected.kind === 'mistake' && (
        <>
          <p className={styles.legend}>
            <span className={styles.legendPlayed}>You played {selected.row.item.playedSan}</span>
            {selected.row.item.expectedSan && (
              <span className={styles.legendExpected}>Your repertoire: {selected.row.item.expectedSan}</span>
            )}
          </p>
          <div className={styles.actions}>
            <a className={styles.linkButton} href={selected.row.item.url} target="_blank" rel="noreferrer">
              Open the game on {selected.row.item.source === 'lichess' ? 'Lichess' : 'Chess.com'}
            </a>
            <Button size="sm" variant="ghost" onClick={() => navigate(routes.practice({ all: true }))}>
              Practice these
            </Button>
          </div>
        </>
      )}
      {selected.kind === 'gap' && (
        <div className={styles.actions}>
          <Button
            variant="primary"
            size="sm"
            icon={<Icon name="plus" size={14} />}
            onClick={() => navigate(routes.build(selected.row.repertoireId, [...selected.row.line]))}
          >
            Add a response
          </Button>
          <a className={styles.textLink} href={selected.row.item.url} target="_blank" rel="noreferrer">
            Latest game: vs {selected.row.item.opponent}
          </a>
        </div>
      )}
    </div>
  );
}

function selectedRow(
  tab: GamesTab,
  selectedId: string | undefined,
  mistakes: readonly MistakeRow[],
  gaps: readonly GapRow[],
  performance: readonly PerformanceRow[],
): Selected | undefined {
  const pick = <T extends { readonly id: string }>(rows: readonly T[]) =>
    rows.find((row) => row.id === selectedId) ?? rows[0];
  switch (tab) {
    case 'mistakes': {
      const row = pick(mistakes);
      return row && { kind: 'mistake', row };
    }
    case 'gaps': {
      const row = pick(gaps);
      return row && { kind: 'gap', row };
    }
    case 'performance': {
      const row = pick(performance);
      return row && { kind: 'performance', row };
    }
    default: {
      const exhaustive: never = tab;
      return exhaustive;
    }
  }
}

function boardViewOf(selected: Selected | undefined): BoardView {
  if (!selected) return { line: [], orientation: 'white', arrows: [] };
  switch (selected.kind) {
    case 'mistake': {
      const { item } = selected.row;
      return {
        line: item.line,
        orientation: item.mySide,
        openingName: item.openingName,
        arrows: [arrowOf(item.playedUci, 'red'), ...(item.expectedUci ? [arrowOf(item.expectedUci, 'green')] : [])],
      };
    }
    case 'gap':
      return {
        line: selected.row.line,
        orientation: selected.row.mySide,
        openingName: selected.row.openingName,
        arrows: [],
      };
    case 'performance':
      return { line: selected.row.line, orientation: selected.row.side, openingName: selected.row.name, arrows: [] };
    default: {
      const exhaustive: never = selected;
      return exhaustive;
    }
  }
}

function arrowOf(uci: string, brush: BoardArrow['brush']): BoardArrow {
  return { from: uci.slice(0, 2), to: uci.slice(2, 4), brush };
}

function sansOf(line: readonly Uci[]): string[] {
  return (playLine([...line]) ?? []).map((move) => move.san);
}

function scoreTone(score: number): 'good' | 'even' | 'bad' {
  if (score >= 0.55) return 'good';
  if (score <= 0.45) return 'bad';
  return 'even';
}

/** Won / drawn / lost from my side: green, grey, red. */
function ResultsBar({
  wins,
  draws,
  losses,
}: {
  readonly wins: number;
  readonly draws: number;
  readonly losses: number;
}) {
  const label = `${wins} won, ${draws} drawn, ${losses} lost`;
  return (
    <span className={styles.results} role="img" aria-label={label} title={label}>
      <span className={styles.won} style={{ flexGrow: wins }} />
      <span className={styles.drawn} style={{ flexGrow: draws }} />
      <span className={styles.lost} style={{ flexGrow: losses }} />
    </span>
  );
}

function ResultBadge({ result }: { readonly result: MistakeRow['result'] }) {
  switch (result) {
    case 'win':
      return <Badge tone="success">Won</Badge>;
    case 'loss':
      return <Badge tone="danger">Lost</Badge>;
    case 'draw':
      return <Badge>Draw</Badge>;
    default: {
      const exhaustive: never = result;
      return exhaustive;
    }
  }
}

function SideSwatch({ side }: { readonly side: Side }) {
  return (
    <span
      className={styles.swatch}
      data-side={side}
      role="img"
      aria-label={side === 'white' ? 'Playing White' : 'Playing Black'}
    />
  );
}

function SyncIcon({ spinning }: { readonly spinning: boolean }) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      className={spinning ? styles.spin : undefined}
      aria-hidden
    >
      <path d="M20 12a8 8 0 01-14.3 4.9M4 12a8 8 0 0114.3-4.9" />
      <path d="M18.5 3v4.2h-4.2M5.5 21v-4.2h4.2" />
    </svg>
  );
}

function LoadError({ message }: { readonly message: string }) {
  return <EmptyState title="Could not load your games" description={message} />;
}

function ListSkeleton() {
  return (
    <div className={styles.skeleton}>
      {Array.from({ length: 4 }, (_, index) => (
        <Skeleton key={index} height={52} shape="block" />
      ))}
    </div>
  );
}

/** POST /games/sync with a toast summarising the SyncReport; 422 (no username) links to settings. */
function useSync() {
  const client = useQueryClient();
  const toast = useToast();
  const navigate = useNavigate();
  return useMutation({
    mutationFn: async () => SyncReport.parse(await unwrap(api.api.games.sync.$post())),
    onSuccess: (report) => {
      void client.invalidateQueries({ queryKey: queryKeys.gamesReview() });
      void client.invalidateQueries({ queryKey: queryKeys.gamesPerformance() });
      void client.invalidateQueries({ queryKey: queryKeys.practiceOverview() });
      toast.show(syncMessage(report), { tone: report.errors.length ? 'danger' : 'success', duration: 6000 });
    },
    onError: (error) => {
      const noUsername = error instanceof ApiError && error.status === 422;
      toast.show(noUsername ? 'Add a Lichess or Chess.com username to sync your games.' : error.message, {
        tone: 'danger',
        action: noUsername ? { label: 'Open settings', onClick: () => navigate(routes.settings()) } : undefined,
      });
    },
  });
}
