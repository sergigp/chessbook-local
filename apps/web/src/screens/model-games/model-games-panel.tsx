import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import { START_EPD } from '@chessbook/domain/chess/epd';
import type { Line } from '@chessbook/domain/chess/line';
import type { Side } from '@chessbook/domain/chess/side';
import type { Uci } from '@chessbook/domain/chess/uci';
import { ModelGame } from '@chessbook/domain/explorer/model-game';
import { api, unwrap } from '../../app/api-client';
import { queryKeys } from '../../app/query-keys';
import { useSettings } from '../../app/use-settings';
import { Chessboard } from '../../board/chessboard';
import { MoveList } from '../../board/move-list';
import { Button } from '../../ui/button';
import { EmptyState } from '../../ui/empty-state';
import { Icon } from '../../ui/icon';
import { ListRow, RowList } from '../../ui/list-row';
import { Skeleton } from '../../ui/skeleton';
import { modelGameMoves } from './model-game-moves';
import styles from './model-games.module.css';

/** Delay between moves while playing a game through. */
const PLAY_THROUGH_MS = 900;

export interface ModelGamesPanelProps {
  /** the current position, as moves from the start */
  readonly line: readonly Uci[];
  readonly onClose: () => void;
  /** board orientation in the viewer, default White */
  readonly orientation?: Side;
  /** inside a Dialog that already has a title and a close button: only the open game's header is drawn */
  readonly bare?: boolean;
}

/**
 * Master games that reached the current position, and a viewer that opens each one at that position.
 * Fits a side panel (builder) or a `<Dialog variant="sheet">`.
 *
 * @example <ModelGamesPanel line={line} onClose={() => setPanel('candidates')} />
 */
export function ModelGamesPanel({ line, onClose, orientation = 'white', bare = false }: ModelGamesPanelProps) {
  const [openId, setOpenId] = useState<string | undefined>(undefined);
  const lineParam = line.join(',');
  const games = useQuery({
    queryKey: queryKeys.modelGames(lineParam),
    queryFn: async () =>
      ModelGame.array().parse(await unwrap(api.api.positions['model-games'].$get({ query: { line: lineParam } }))),
  });
  const open = games.data?.find((game) => game.id === openId);

  return (
    <section className={styles.panel} aria-label="Model games">
      {(!bare || open) && (
        <header className={styles.header}>
          {open ? (
            <button
              type="button"
              className={styles.iconButton}
              onClick={() => setOpenId(undefined)}
              aria-label="All model games"
            >
              <Icon name="chevron-left" />
            </button>
          ) : null}
          <div className={styles.titles}>
            <h3 className={styles.title}>
              {open ? `${shortName(open.white)} vs ${shortName(open.black)}` : 'Model games'}
            </h3>
            <p className={styles.subtitle}>
              {open
                ? [open.year, resultLabel(open.result)].filter(Boolean).join(', ')
                : 'Master games that reached this position'}
            </p>
          </div>
          {!bare && (
            <button type="button" className={styles.iconButton} onClick={onClose} aria-label="Close model games">
              <Icon name="cross" size={16} />
            </button>
          )}
        </header>
      )}
      {open ? (
        <ModelGameViewer key={open.id} game={open} line={line} orientation={orientation} />
      ) : (
        <GameList
          games={games.data}
          loading={games.isPending}
          error={games.isError ? games.error.message : undefined}
          onOpen={setOpenId}
        />
      )}
    </section>
  );
}

function GameList(props: {
  readonly games?: readonly ModelGame[];
  readonly loading: boolean;
  readonly error?: string;
  readonly onOpen: (id: string) => void;
}) {
  if (props.loading) {
    return (
      <div className={styles.list}>
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} height={48} shape="block" />
        ))}
      </div>
    );
  }
  if (props.error) return <EmptyState title="Model games are unavailable" description={props.error} />;
  if (!props.games?.length) {
    return (
      <EmptyState title="No master games here" description="Masters rarely reach this position. Try an earlier move." />
    );
  }
  return (
    <div className={styles.list}>
      <RowList label="Model games">
        {props.games.map((game) => (
          <ListRow
            key={game.id}
            title={
              <span className={styles.players}>
                <Player name={game.white} rating={game.whiteRating} side="white" />
                <Player name={game.black} rating={game.blackRating} side="black" />
              </span>
            }
            meta={
              <span className={styles.meta}>
                <span className={styles.result}>{resultLabel(game.result)}</span>
                {game.year && <span className={styles.year}>{game.year}</span>}
              </span>
            }
            onClick={() => props.onOpen(game.id)}
          />
        ))}
      </RowList>
    </div>
  );
}

function Player({ name, rating, side }: { readonly name: string; readonly rating?: number; readonly side: Side }) {
  return (
    <span className={styles.player}>
      <span className={styles.swatch} data-side={side} aria-hidden />
      <span className={styles.playerName}>{name}</span>
      {rating && <span className={styles.rating}>{rating}</span>}
    </span>
  );
}

function ModelGameViewer({
  game,
  line,
  orientation,
}: {
  readonly game: ModelGame;
  readonly line: readonly Uci[];
  readonly orientation: Side;
}) {
  const { settings } = useSettings();
  const detail = useQuery({
    queryKey: queryKeys.modelGame(game.id),
    queryFn: async () =>
      ModelGame.parse(await unwrap(api.api.positions['model-games'][':id'].$get({ param: { id: game.id } }))),
    staleTime: Number.POSITIVE_INFINITY,
  });
  const parsed = useMemo(
    () => (detail.data?.pgn ? modelGameMoves(detail.data.pgn, [...line] as Line) : undefined),
    [detail.data, line],
  );
  const [ply, setPly] = useState<number | undefined>(undefined);
  const [playing, setPlaying] = useState(false);
  const total = parsed?.moves.length ?? 0;
  const current = Math.min(ply ?? parsed?.startPly ?? 0, total);
  const epd = current === 0 ? START_EPD : (parsed?.moves[current - 1]?.epdAfter ?? START_EPD);

  const autoplaying = playing && current < total;
  useEffect(() => {
    if (!autoplaying) return;
    const timer = setTimeout(() => setPly(current + 1), PLAY_THROUGH_MS);
    return () => clearTimeout(timer);
  }, [autoplaying, current]);

  const go = (next: number) => {
    setPlaying(false);
    setPly(Math.max(0, Math.min(total, next)));
  };
  useViewerKeys({ ply: current, total, onNavigate: go });

  return (
    <div className={styles.viewer}>
      <div className={styles.board}>
        <Chessboard
          epd={epd}
          orientation={orientation}
          movableColor="none"
          lastMove={current > 0 ? parsed?.moves[current - 1]?.uci : undefined}
          animation={settings.animation}
        />
      </div>
      <div className={styles.controls} role="toolbar" aria-label="Game navigation">
        <Button size="sm" variant="ghost" onClick={() => go(0)} disabled={current === 0} aria-label="First move">
          <Icon name="chevron-left" size={14} />
          <Icon name="chevron-left" size={14} className={styles.double} />
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => go(current - 1)}
          disabled={current === 0}
          aria-label="Previous move"
        >
          <Icon name="chevron-left" size={16} />
        </Button>
        <Button
          size="sm"
          variant={autoplaying ? 'secondary' : 'primary'}
          onClick={() => setPlaying(!autoplaying)}
          disabled={!parsed || current >= total}
          aria-pressed={autoplaying}
        >
          {autoplaying ? 'Pause' : 'Play through'}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => go(current + 1)}
          disabled={current >= total}
          aria-label="Next move"
        >
          <Icon name="chevron-right" size={16} />
        </Button>
        <Button size="sm" variant="ghost" onClick={() => go(total)} disabled={current >= total} aria-label="Last move">
          <Icon name="chevron-right" size={14} />
          <Icon name="chevron-right" size={14} className={styles.double} />
        </Button>
      </div>
      {detail.isPending ? (
        <div className={styles.movesSkeleton}>
          <Skeleton width="90%" />
          <Skeleton width="70%" />
        </div>
      ) : parsed ? (
        <div className={styles.moves}>
          {parsed.startPly > 0 && current !== parsed.startPly && (
            <button type="button" className={styles.backToPosition} onClick={() => go(parsed.startPly)}>
              Back to your position
            </button>
          )}
          <MoveList sans={parsed.moves.map((move) => move.san)} currentPly={current} onSelectPly={go} />
        </div>
      ) : (
        <p className={styles.error}>This game could not be loaded.</p>
      )}
      <a className={styles.external} href={game.url} target="_blank" rel="noreferrer">
        Open on Lichess
      </a>
    </div>
  );
}

/**
 * ←/→/Home/End for the viewer. Registered in the capture phase and marked handled, so a board screen behind the
 * panel (the builder) does not also navigate.
 */
function useViewerKeys(options: {
  readonly ply: number;
  readonly total: number;
  readonly onNavigate: (ply: number) => void;
}) {
  const latest = useRef(options);
  useEffect(() => {
    latest.current = options;
  });
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
      )
        return;
      const { ply, total, onNavigate } = latest.current;
      const next =
        event.key === 'ArrowLeft'
          ? ply - 1
          : event.key === 'ArrowRight'
            ? ply + 1
            : event.key === 'Home'
              ? 0
              : event.key === 'End'
                ? total
                : undefined;
      if (next === undefined) return;
      event.preventDefault();
      event.stopPropagation();
      onNavigate(next);
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, []);
}

function resultLabel(result: ModelGame['result']): string {
  switch (result) {
    case '1-0':
      return 'White won';
    case '0-1':
      return 'Black won';
    case '1/2-1/2':
      return 'Draw';
    default: {
      const exhaustive: never = result;
      return exhaustive;
    }
  }
}

/** "Carlsen, M." → "Carlsen". */
function shortName(name: string): string {
  return name.split(',')[0]?.trim() || name;
}
