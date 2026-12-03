import { useState } from 'react';
import type { Uci } from '@chessbook/domain/chess/uci';
import type { CandidateMove } from '@chessbook/domain/explorer/candidate-move';
import { formatEval, formatPercent } from '../../lib/repertoire-format';
import { MoveBadge } from '../ui/badge';
import { Skeleton } from '../ui/skeleton';
import { WdlBar } from '../ui/wdl-bar';
import { candidateOpeningLabel, visibleRows } from '../../lib/builder-logic';
import styles from './builder.module.css';

export interface CandidateListProps {
  readonly candidates: readonly CandidateMove[];
  readonly showStats: boolean;
  /** the position's own opening name: rows only repeat a name when it changes */
  readonly currentOpening?: string | undefined;
  readonly onChoose: (uci: Uci) => void;
  readonly onHover: (uci: Uci | undefined) => void;
}

/**
 * Chessbook's candidate table: SAN + badges, opening name, popularity; with stats, Masters %, Eval and Peer results.
 */
export function CandidateList({ candidates, showStats, currentOpening, onChoose, onHover }: CandidateListProps) {
  const [expanded, setExpanded] = useState(false);
  const { shown, hidden } = visibleRows(candidates, expanded);
  if (candidates.length === 0) {
    return <p className={styles.emptyNote}>No games reach this position at your level. Play any move on the board.</p>;
  }
  return (
    <div className={styles.candidates} data-stats={showStats || undefined}>
      {showStats && (
        <div className={styles.candidateHead} aria-hidden>
          <span>Move</span>
          <span>Masters</span>
          <span>Eval</span>
          <span>Peer results</span>
        </div>
      )}
      <ul className={styles.candidateList} aria-label="Candidate moves">
        {shown.map((candidate) => (
          <li key={candidate.uci}>
            <button
              type="button"
              className={styles.candidate}
              onClick={() => onChoose(candidate.uci)}
              onMouseEnter={() => onHover(candidate.uci)}
              onMouseLeave={() => onHover(undefined)}
              onFocus={() => onHover(candidate.uci)}
              onBlur={() => onHover(undefined)}
            >
              <span className={styles.candidateMain}>
                <span className={styles.candidateSan}>
                  {candidate.san}
                  {candidate.badges.map((badge) => (
                    <MoveBadge key={badge} badge={badge} />
                  ))}
                </span>
                <span className={styles.candidateName}>
                  {candidateOpeningLabel(candidate.openingName, currentOpening) ??
                    `Played in ${formatPercent(candidate.moveProbability)} of games`}
                </span>
              </span>
              {showStats ? (
                <>
                  <span className={styles.stat} title={`${candidate.masterGames.toLocaleString()} master games`}>
                    {candidate.masterGames > 0 ? formatPercent(candidate.masterShare) : '—'}
                  </span>
                  <span className={styles.stat}>
                    {candidate.evaluation ? (
                      formatEval(candidate.evaluation)
                    ) : candidate.evaluationPending ? (
                      <Skeleton width={30} height={12} />
                    ) : (
                      '—'
                    )}
                  </span>
                  <span className={styles.peer} title={`${candidate.games.toLocaleString()} games at your level`}>
                    <WdlBar results={candidate.peer} />
                  </span>
                </>
              ) : (
                <span className={styles.popularity}>{formatPercent(candidate.moveProbability)}</span>
              )}
            </button>
          </li>
        ))}
      </ul>
      {hidden > 0 && (
        <button type="button" className={styles.showMore} onClick={() => setExpanded(true)}>
          Show {hidden} more
        </button>
      )}
    </div>
  );
}

/** Placeholder rows while the first report loads. */
export function CandidateSkeleton() {
  return (
    <div className={styles.skeletonRows} aria-hidden>
      {Array.from({ length: 5 }, (_, index) => (
        <div key={index} className={styles.skeletonRow}>
          <Skeleton width={36} height={16} />
          <Skeleton width={`${60 - index * 6}%`} height={12} />
        </div>
      ))}
    </div>
  );
}
