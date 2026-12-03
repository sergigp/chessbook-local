import { Link } from 'react-router';
import type { MistakeRow } from '../../lib/game-review-rows';
import { resultBadgeLook } from '../../lib/game-review';
import { routes } from '../../routes';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { EmptyState } from '../ui/empty-state';
import { ListRow } from '../ui/list-row';
import { RowList } from '../ui/row-list';
import { ReviewListSkeleton } from './review-list-skeleton';
import { ReviewLoadError } from './review-load-error';
import { ReviewTabIntro } from './review-tab-intro';
import { SideSwatch } from './side-swatch';
import styles from './games.module.css';

export interface MistakesTabProps {
  readonly rows: readonly MistakeRow[];
  readonly loading: boolean;
  readonly error?: string | undefined;
  readonly selectedId?: string | undefined;
  readonly onSelect: (id: string) => void;
  readonly onSync: () => void;
}

/** Games where I left my repertoire, newest first. */
export function MistakesTab({ rows, loading, error, selectedId, onSelect, onSync }: MistakesTabProps) {
  if (loading) return <ReviewListSkeleton />;
  if (error !== undefined) return <ReviewLoadError message={error} />;
  return (
    <>
      <ReviewTabIntro
        title="Correct your opening mistakes"
        text="Games where you left your repertoire. Each move you missed is due for practice now."
        action={
          rows.length > 0 && (
            <Link to={routes.practice({ all: true })} className={styles.linkButton}>
              Practice these
            </Link>
          )
        }
      />
      {rows.length === 0 ? (
        <EmptyState
          title="No opening mistakes found"
          description="Sync your games to check them against your repertoires. Games where you played your prepared moves don’t show up here."
          action={
            <Button size="sm" onClick={onSync}>
              Sync games
            </Button>
          }
        />
      ) : (
        <RowList label="Mistakes">
          {rows.map((row) => (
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
              selected={row.id === selectedId}
              onClick={() => onSelect(row.id)}
            />
          ))}
        </RowList>
      )}
    </>
  );
}

function ResultBadge({ result }: { readonly result: MistakeRow['result'] }) {
  const look = resultBadgeLook(result);
  return <Badge tone={look.tone}>{look.label}</Badge>;
}
