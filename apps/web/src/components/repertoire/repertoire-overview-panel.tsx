import { useState } from 'react';
import { Link } from 'react-router';
import type { RepertoireOverview } from '@chessbook/domain/repertoire/repertoire-overview';
import { routes } from '../../routes';
import { AutofillDialog } from './autofill-dialog';
import { formatDueIn } from '../../lib/due-in';
import { formatSanLine } from '../../lib/move-notation';
import { formatIncidence, formatPercent } from '../../lib/percent';
import { useRepertoireGaps } from '../../queries/repertoires';
import { Button } from '../ui/button';
import { ListRow } from '../ui/list-row';
import { RowList } from '../ui/row-list';
import { Card } from '../ui/card';
import { ProgressBar } from '../ui/progress-bar';
import { Skeleton } from '../ui/skeleton';
import styles from './repertoire.module.css';

const TOP_GAPS = 8;

const STATS: readonly { readonly key: 'effectiveness' | 'soundness' | 'learnability'; readonly hint: string }[] = [
  { key: 'effectiveness', hint: 'How often your moves win at your level' },
  { key: 'soundness', hint: 'How close your moves are to the engine’s best' },
  { key: 'learnability', hint: 'How natural and popular your moves are' },
];

/** Coverage + mastery with their next actions, stats and the biggest gaps. */
export function RepertoireOverviewPanel({
  id,
  overview,
}: {
  readonly id: string;
  readonly overview: RepertoireOverview | undefined;
}) {
  const [autofillOpen, setAutofillOpen] = useState(false);
  const gaps = useRepertoireGaps(id, TOP_GAPS, overview?.updating ?? false);

  if (!overview) {
    return (
      <div className={styles.columns}>
        <Skeleton height={190} shape="block" />
        <Skeleton height={190} shape="block" />
      </div>
    );
  }

  const coverage = overview.coverage;
  const nextDue = formatDueIn(overview.nextDueAt, new Date());
  const dueLabel = overview.dueCount > 0 ? `${overview.dueCount} due` : nextDue && `due ${nextDue}`;
  const buildTarget = routes.build(id, overview.biggestGap?.line ?? []);
  return (
    <>
      <div className={styles.columns}>
        <Card className={styles.metric}>
          <div className={styles.metricHead}>
            <span className={styles.metricValue}>{coverage === undefined ? '…' : formatPercent(coverage)}</span>
            <span className={styles.metricLabel}>complete</span>
            {overview.updating && <span className={styles.updating}>Updating…</span>}
          </div>
          <ProgressBar value={coverage ?? 0} hideValue label="Coverage" />
          <p className={styles.metricNote}>
            Covers the positions you reach in at least 1 in {Math.round(1 / overview.threshold)} games.
            {overview.biggestGap && (
              <>
                {' '}
                Biggest gap: <strong>{formatSanLine(overview.biggestGap.sanLine)}</strong> (
                {formatIncidence(overview.biggestGap.incidence)}).
              </>
            )}
          </p>
          <div className={styles.metricActions}>
            <Link to={buildTarget} className={styles.primaryLink}>
              {overview.savedCount === 0 ? 'Start building' : `Continue building (${overview.savedCount} saved)`}
            </Link>
            {overview.biggestGap && <Button onClick={() => setAutofillOpen(true)}>Autofill remaining gaps</Button>}
          </div>
        </Card>
        <Card className={styles.metric}>
          <div className={styles.metricHead}>
            <span className={styles.metricValue}>{formatPercent(overview.mastery)}</span>
            <span className={styles.metricLabel}>mastered</span>
          </div>
          <ProgressBar value={overview.mastery} hideValue label="Mastery" tone="success" />
          <p className={styles.metricNote}>
            How well you remember your moves, weighted by how often you will meet them.
          </p>
          <div className={styles.metricActions}>
            {overview.savedCount > 0 ? (
              <Link
                to={routes.practice({ repertoireId: id, all: overview.dueCount === 0 ? true : undefined })}
                className={overview.dueCount > 0 ? styles.primaryLink : styles.secondaryLink}
              >
                Continue learning{dueLabel ? ` (${dueLabel})` : ''}
              </Link>
            ) : (
              <span className={styles.metricNote}>Save some moves first, then practise them here.</span>
            )}
          </div>
        </Card>
      </div>

      <div className={styles.columns}>
        <Card
          title="Stats"
          actions={overview.stats && <span className={styles.total}>{Math.round(overview.stats.total)}/300</span>}
        >
          {overview.stats ? (
            <div className={styles.stats}>
              {STATS.map((stat) => (
                <div key={stat.key} className={styles.stat} title={stat.hint}>
                  <div className={styles.statHead}>
                    <span className={styles.statName}>{capitalise(stat.key)}</span>
                    <span className={styles.statValue}>{Math.round(overview.stats?.[stat.key] ?? 0)}</span>
                  </div>
                  <ProgressBar value={(overview.stats?.[stat.key] ?? 0) / 100} hideValue size="sm" tone="info" />
                  <span className={styles.statHint}>{stat.hint}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className={styles.metricNote}>
              {overview.updating ? 'Calculating…' : 'Stats appear once your repertoire has some moves.'}
            </p>
          )}
        </Card>
        <Card title="Biggest gaps" flush>
          {gaps.isLoading ? (
            <div className={styles.padded}>
              <Skeleton />
            </div>
          ) : gaps.isError ? (
            <p className={`${styles.metricNote} ${styles.padded}`}>Could not load the gaps: {gaps.error.message}</p>
          ) : gaps.data && gaps.data.length > 0 ? (
            <RowList label="Biggest gaps">
              {gaps.data.map((gap) => (
                <ListRow
                  key={gap.epd}
                  title={formatSanLine(gap.sanLine)}
                  description={gap.openingName}
                  meta={formatIncidence(gap.incidence)}
                  to={routes.build(id, gap.line)}
                />
              ))}
            </RowList>
          ) : (
            <p className={`${styles.metricNote} ${styles.padded}`}>
              {overview.updating ? 'Looking for gaps…' : 'No gaps at this coverage depth. Nice work.'}
            </p>
          )}
        </Card>
      </div>
      <AutofillDialog open={autofillOpen} onClose={() => setAutofillOpen(false)} repertoireId={id} />
    </>
  );
}

function capitalise(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1);
}
