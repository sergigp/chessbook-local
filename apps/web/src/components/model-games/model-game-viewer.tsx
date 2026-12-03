import { useEffect, useMemo, useState } from 'react';
import type { Side } from '@chessbook/domain/chess/side';
import type { Uci } from '@chessbook/domain/chess/uci';
import type { ModelGame } from '@chessbook/domain/explorer/model-game';
import { useViewerKeys } from '../../hooks/use-viewer-keys';
import { modelGameMoves, type ModelGameMoves } from '../../lib/model-game-moves';
import { clampPly, replayPosition, showsBackToPosition } from '../../lib/model-game-replay';
import { useModelGame } from '../../queries/model-games';
import { useSettings } from '../../queries/settings';
import { Chessboard } from '../board/chessboard';
import { MoveList } from '../board/move-list';
import { Button } from '../ui/button';
import { Icon } from '../ui/icon';
import { Skeleton } from '../ui/skeleton';
import styles from './model-games.module.css';

/** Delay between moves while playing a game through. */
const PLAY_THROUGH_MS = 900;

export interface ModelGameViewerProps {
  readonly game: ModelGame;
  /** the user's position, where the game opens */
  readonly line: readonly Uci[];
  readonly orientation: Side;
}

/** One model game on a board, opened at the user's position, with step, jump and play-through controls. */
export function ModelGameViewer({ game, line, orientation }: ModelGameViewerProps) {
  const { settings } = useSettings();
  const detail = useModelGame(game.id);
  const parsed = useMemo(
    () => (detail.data?.pgn ? modelGameMoves(detail.data.pgn, line) : undefined),
    [detail.data, line],
  );
  const [ply, setPly] = useState<number | undefined>(undefined);
  const [playing, setPlaying] = useState(false);
  const position = replayPosition(parsed, ply);
  const { ply: current, total } = position;

  const autoplaying = playing && current < total;
  useEffect(() => {
    if (!autoplaying) return;
    const timer = setTimeout(() => setPly(current + 1), PLAY_THROUGH_MS);
    return () => clearTimeout(timer);
  }, [autoplaying, current]);

  const go = (next: number) => {
    setPlaying(false);
    setPly(clampPly(next, total));
  };
  useViewerKeys({ ply: current, total, onNavigate: go });

  return (
    <div className={styles.viewer}>
      <div className={styles.board}>
        <Chessboard
          epd={position.epd}
          orientation={orientation}
          movableColor="none"
          lastMove={position.lastMove}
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
        <PlayButton
          autoplaying={autoplaying}
          disabled={!parsed || current >= total}
          onToggle={() => setPlaying(!autoplaying)}
        />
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
      <ViewerMoves loading={detail.isPending} moves={parsed} ply={current} onSelectPly={go} />
      <a className={styles.external} href={game.url} target="_blank" rel="noreferrer">
        Open on Lichess
      </a>
    </div>
  );
}

function PlayButton({
  autoplaying,
  disabled,
  onToggle,
}: {
  readonly autoplaying: boolean;
  readonly disabled: boolean;
  readonly onToggle: () => void;
}) {
  if (autoplaying) {
    return (
      <Button size="sm" variant="secondary" onClick={onToggle} disabled={disabled} aria-pressed>
        Pause
      </Button>
    );
  }
  return (
    <Button size="sm" variant="primary" onClick={onToggle} disabled={disabled} aria-pressed={false}>
      Play through
    </Button>
  );
}

function ViewerMoves({
  loading,
  moves,
  ply,
  onSelectPly,
}: {
  readonly loading: boolean;
  readonly moves?: ModelGameMoves;
  readonly ply: number;
  readonly onSelectPly: (ply: number) => void;
}) {
  if (loading) {
    return (
      <div className={styles.movesSkeleton}>
        <Skeleton width="90%" />
        <Skeleton width="70%" />
      </div>
    );
  }
  if (!moves) return <p className={styles.error}>This game could not be loaded.</p>;
  return (
    <div className={styles.moves}>
      {showsBackToPosition(moves, ply) && (
        <button type="button" className={styles.backToPosition} onClick={() => onSelectPly(moves.startPly)}>
          Back to your position
        </button>
      )}
      <MoveList sans={moves.moves.map((move) => move.san)} currentPly={ply} onSelectPly={onSelectPly} />
    </div>
  );
}
