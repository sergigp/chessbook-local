import type { Side } from '@chessbook/domain/chess/side';
import type { ModelGame } from '@chessbook/domain/explorer/model-game';
import { resultLabel } from '../../lib/model-game-labels';
import { EmptyState } from '../ui/empty-state';
import { ListRow } from '../ui/list-row';
import { RowList } from '../ui/row-list';
import { Skeleton } from '../ui/skeleton';
import styles from './model-games.module.css';

export interface ModelGameListProps {
  readonly games?: readonly ModelGame[];
  readonly loading: boolean;
  readonly error?: string;
  readonly onOpen: (id: string) => void;
}

/** The master games that reached a position, one row each (players, ratings, result, year). */
export function ModelGameList(props: ModelGameListProps) {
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
