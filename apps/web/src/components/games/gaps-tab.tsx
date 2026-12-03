import type { GapRow } from '../../lib/game-review-rows';
import { gapDescription } from '../../lib/game-review';
import { EmptyState } from '../ui/empty-state';
import { ListRow } from '../ui/list-row';
import { RowList } from '../ui/row-list';
import { ReviewListSkeleton } from './review-list-skeleton';
import { ReviewLoadError } from './review-load-error';
import { ReviewTabIntro } from './review-tab-intro';
import { SideSwatch } from './side-swatch';

export interface GapsTabProps {
  readonly rows: readonly GapRow[];
  readonly loading: boolean;
  readonly error?: string | undefined;
  readonly selectedId?: string | undefined;
  readonly onSelect: (id: string) => void;
}

/** Opponent moves my repertoire has no answer for, most frequent first. */
export function GapsTab({ rows, loading, error, selectedId, onSelect }: GapsTabProps) {
  if (loading) return <ReviewListSkeleton />;
  if (error !== undefined) return <ReviewLoadError message={error} />;
  return (
    <>
      <ReviewTabIntro
        title="Fill the gaps your opponents found"
        text="Moves your opponents played often enough to prepare for, where your repertoire has no answer yet."
      />
      {rows.length === 0 ? (
        <EmptyState
          title="No gaps found"
          description="Every common move your opponents played has an answer in your repertoire."
        />
      ) : (
        <RowList label="Gaps">
          {rows.map((row) => (
            <ListRow
              key={row.id}
              leading={<SideSwatch side={row.mySide} />}
              title={row.lineSan}
              description={gapDescription(row)}
              selected={row.id === selectedId}
              onClick={() => onSelect(row.id)}
            />
          ))}
        </RowList>
      )}
    </>
  );
}
