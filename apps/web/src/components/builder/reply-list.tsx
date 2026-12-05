import { useState } from 'react';
import type { Uci } from '@chessbook/domain/chess/uci';
import type { CandidateMove } from '@chessbook/domain/explorer/candidate-move';
import { formatPercent } from '../../lib/percent';
import { Icon } from '../ui/icon';
import { candidateOpeningLabel, visibleRows } from '../../lib/candidate-rows';
import { type ReplyStatus } from '../../lib/reply-status';
import styles from './builder.module.css';

export interface ReplyListProps {
  readonly replies: readonly CandidateMove[];
  readonly statusOf: (reply: CandidateMove) => ReplyStatus;
  /** reply about to be auto-played */
  readonly upcoming?: Uci | undefined;
  readonly currentOpening?: string | undefined;
  readonly onChoose: (uci: Uci) => void;
  readonly onHover: (uci: Uci | undefined) => void;
}

const STATUS_LABEL: Record<ReplyStatus, string> = {
  prepared: 'Prepared',
  gap: 'Needs a move',
  rare: 'Rare',
  optional: 'Optional',
};

/** Opponent replies with their probability and whether my repertoire answers them. */
export function ReplyList({ replies, statusOf, upcoming, currentOpening, onChoose, onHover }: ReplyListProps) {
  const [expanded, setExpanded] = useState(false);
  const { shown, hidden } = visibleRows(replies, expanded);
  if (replies.length === 0) {
    return <p className={styles.emptyNote}>No games continue from here. Play your opponent's move on the board.</p>;
  }
  return (
    <>
      <ul className={styles.candidateList} aria-label="Opponent replies">
        {shown.map((reply) => {
          const status = statusOf(reply);
          return (
            <li key={reply.uci}>
              <button
                type="button"
                className={styles.reply}
                data-upcoming={reply.uci === upcoming || undefined}
                onClick={() => onChoose(reply.uci)}
                onMouseEnter={() => onHover(reply.uci)}
                onMouseLeave={() => onHover(undefined)}
              >
                <span className={styles.replyShare}>
                  <span className={styles.replyShareFill} style={{ width: `${reply.moveProbability * 100}%` }} />
                  <span className={styles.replyPercent}>{formatPercent(reply.moveProbability)}</span>
                </span>
                <span className={styles.candidateMain}>
                  <span className={styles.candidateSan}>{reply.san}</span>
                  {reply.openingName && (
                    <span className={styles.candidateName}>
                      {candidateOpeningLabel(reply.openingName, currentOpening) ?? reply.openingName}
                    </span>
                  )}
                </span>
                <span className={styles.status} data-status={status}>
                  {status === 'prepared' && <Icon name="check" size={13} />}
                  {STATUS_LABEL[status]}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {hidden > 0 && (
        <button type="button" className={styles.showMore} onClick={() => setExpanded(true)}>
          Show {hidden} more
        </button>
      )}
    </>
  );
}
