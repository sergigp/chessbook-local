import { useState } from 'react';
import { Link } from 'react-router';
import type { GamesSource } from '../../api/games';
import {
  gamesImportButtonLabel,
  gamesSourceOptions,
  minGamesDescription,
  type GamesImportPhase,
} from '../../lib/import-copy';
import { useSettings } from '../../queries/settings';
import { routes } from '../../routes';
import { Button } from '../ui/button';
import { NumberStepper } from '../ui/number-stepper';
import { Segmented } from '../ui/segmented';
import styles from './import.module.css';

export interface GamesFormProps {
  readonly pending: boolean;
  readonly phase?: GamesImportPhase | undefined;
  readonly onSubmit: (source: GamesSource, minGames: number) => void;
}

/** Which of my game sites to build from and how often a move must have been played. */
export function GamesForm({ pending, phase, onSubmit }: GamesFormProps) {
  const { settings, loaded } = useSettings();
  const [source, setSource] = useState<GamesSource>('all');
  const [minGames, setMinGames] = useState(3);
  const connected = Boolean(settings.lichessUsername || settings.chesscomUsername);
  if (loaded && !connected) {
    return (
      <div className={styles.fields}>
        <p className={styles.help}>
          Add your Lichess or Chess.com username first, then come back to build this repertoire from your games.
        </p>
        <Link to={routes.settings()} className={styles.linkButton}>
          Open settings
        </Link>
      </div>
    );
  }
  return (
    <form
      className={styles.fields}
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit(source, minGames);
      }}
    >
      <div className={styles.label}>
        Games from
        <Segmented label="Games from" options={gamesSourceOptions(settings)} value={source} onChange={setSource} />
      </div>
      <NumberStepper
        label="Minimum games"
        description={minGamesDescription(minGames)}
        value={minGames}
        min={1}
        max={50}
        onChange={setMinGames}
      />
      <p className={styles.help}>
        Your recent games are fetched first. At your turn the move you play most is added; at your opponent’s turn every
        reply that reached the minimum.
      </p>
      <div className={styles.submit}>
        <Button type="submit" variant="primary" loading={pending}>
          {gamesImportButtonLabel(phase)}
        </Button>
      </div>
    </form>
  );
}
