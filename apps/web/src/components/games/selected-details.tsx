import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { gameSiteName, sansOf, type BoardView, type SelectedRow } from '../../lib/game-review';
import type { GapRow, MistakeRow } from '../../lib/game-review-rows';
import { routes } from '../../routes';
import { MoveList } from '../board/move-list';
import { ModelGamesPanel } from '../model-games/model-games-panel';
import { Button } from '../ui/button';
import { Dialog } from '../ui/dialog';
import { Icon } from '../ui/icon';
import styles from './games.module.css';

export interface SelectedDetailsProps {
  readonly selected?: SelectedRow | undefined;
  readonly view: BoardView;
}

/** Under the board: the selected row's moves, its model games and what to do about it. */
export function SelectedDetails({ selected, view }: SelectedDetailsProps) {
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
      {selected.kind === 'mistake' && <MistakeActions row={selected.row} />}
      {selected.kind === 'gap' && <GapActions row={selected.row} />}
    </div>
  );
}

function MistakeActions({ row }: { readonly row: MistakeRow }) {
  const navigate = useNavigate();
  return (
    <>
      <p className={styles.legend}>
        <span className={styles.legendPlayed}>You played {row.item.playedSan}</span>
        {row.item.expectedSan && <span className={styles.legendExpected}>Your repertoire: {row.item.expectedSan}</span>}
      </p>
      <div className={styles.actions}>
        <a className={styles.linkButton} href={row.item.url} target="_blank" rel="noreferrer">
          Open the game on {gameSiteName(row.item.source)}
        </a>
        <Button size="sm" variant="ghost" onClick={() => navigate(routes.practice({ all: true }))}>
          Practice these
        </Button>
      </div>
    </>
  );
}

function GapActions({ row }: { readonly row: GapRow }) {
  const navigate = useNavigate();
  return (
    <div className={styles.actions}>
      <Button
        variant="primary"
        size="sm"
        icon={<Icon name="plus" size={14} />}
        onClick={() => navigate(routes.build(row.repertoireId, [...row.line]))}
      >
        Add a response
      </Button>
      <a className={styles.textLink} href={row.item.url} target="_blank" rel="noreferrer">
        Latest game: vs {row.item.opponent}
      </a>
    </div>
  );
}
