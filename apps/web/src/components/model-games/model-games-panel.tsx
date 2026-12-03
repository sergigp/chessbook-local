import { useState } from 'react';
import type { Side } from '@chessbook/domain/chess/side';
import type { Uci } from '@chessbook/domain/chess/uci';
import { modelGamesHeading } from '../../lib/model-game-labels';
import { useModelGames } from '../../queries/model-games';
import { Icon } from '../ui/icon';
import { ModelGameList } from './model-game-list';
import { ModelGameViewer } from './model-game-viewer';
import styles from './model-games.module.css';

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
  const games = useModelGames(line);
  const open = games.data?.find((game) => game.id === openId);
  const heading = modelGamesHeading(open);

  return (
    <section className={styles.panel} aria-label="Model games">
      {(!bare || open) && (
        <header className={styles.header}>
          {open && (
            <button
              type="button"
              className={styles.iconButton}
              onClick={() => setOpenId(undefined)}
              aria-label="All model games"
            >
              <Icon name="chevron-left" />
            </button>
          )}
          <div className={styles.titles}>
            <h3 className={styles.title}>{heading.title}</h3>
            <p className={styles.subtitle}>{heading.subtitle}</p>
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
        <ModelGameList
          games={games.data}
          loading={games.isPending}
          error={games.isError ? games.error.message : undefined}
          onOpen={setOpenId}
        />
      )}
    </section>
  );
}
