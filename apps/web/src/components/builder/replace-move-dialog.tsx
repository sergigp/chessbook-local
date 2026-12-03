import { playLine } from '@chessbook/domain/chess/position';
import type { Uci } from '@chessbook/domain/chess/uci';
import type { SavedMove } from '@chessbook/domain/explorer/saved-move';
import type { TreeNode } from '@chessbook/domain/repertoire/tree-node';
import { formatSanLine, moveLabel } from '../../lib/move-notation';
import { plural } from '../../lib/plural';
import { Button } from '../ui/button';
import { Dialog } from '../ui/dialog';
import { formatSansFrom } from '../../lib/move-notation';
import { replacedLine } from '../../lib/repertoire-tree';
import styles from './builder.module.css';

/** Plies of the replaced line shown before cutting it with "…". */
const PREVIEW_PLIES = 10;

export interface ReplaceMoveDialogProps {
  /** the position where the new move is played */
  readonly line: readonly Uci[];
  readonly newUci: Uci;
  /** my saved moves at this position */
  readonly saved: readonly SavedMove[];
  readonly tree: readonly TreeNode[];
  readonly onReplace: (oldUci: Uci) => void;
  readonly onAddAlternative: () => void;
  readonly onCancel: () => void;
}

/**
 * Asked when a new own move is chosen where one is already saved: shows the saved line(s) that would be removed and
 * offers to replace one of them or keep both.
 */
export function ReplaceMoveDialog({
  line,
  newUci,
  saved,
  tree,
  onReplace,
  onAddAlternative,
  onCancel,
}: ReplaceMoveDialogProps) {
  const played = playLine([...line, newUci]) ?? [];
  const newSan = played.at(-1)?.san ?? newUci;
  const before = formatSanLine(played.slice(0, -1).map((move) => move.san));
  return (
    <Dialog
      open
      onClose={onCancel}
      title={`Replace your move with ${moveLabel(line.length, newSan)}?`}
      footer={
        <>
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
          <Button onClick={onAddAlternative}>Keep both (add alternative)</Button>
        </>
      }
    >
      <p className={styles.replaceIntro}>
        After <strong>{before}</strong> you already play{' '}
        {saved.map((move, index) => (
          <span key={move.uci}>
            {index > 0 && (index === saved.length - 1 ? ' and ' : ', ')}
            <strong>{moveLabel(line.length, move.san)}</strong>
          </span>
        ))}
        . Replacing removes that move and everything you saved after it, then saves{' '}
        <span className={styles.replaceNew}>{moveLabel(line.length, newSan)}</span>.
      </p>
      <ul className={styles.replaceRows} aria-label="Lines that would be replaced">
        {saved.map((move) => {
          const removed = replacedLine(tree, line, move.uci);
          return (
            <li key={move.uci} className={styles.replaceRow}>
              <span className={styles.replaceLine}>
                <span className={styles.replaceSans}>{previewLine(line.length, removed?.sans ?? [move.san])}</span>
                <span className={styles.replaceMeta}>
                  {removed && removed.ownMoves > 1
                    ? `${plural(removed.ownMoves, 'saved move')} from here on will be removed (all branches)`
                    : 'Only this move will be removed'}
                </span>
              </span>
              <Button variant="danger" size="sm" onClick={() => onReplace(move.uci)}>
                Replace {moveLabel(line.length, move.san)}
              </Button>
            </li>
          );
        })}
      </ul>
    </Dialog>
  );
}

function previewLine(startPly: number, sans: readonly string[]): string {
  const text = formatSansFrom(startPly, sans.slice(0, PREVIEW_PLIES));
  return sans.length > PREVIEW_PLIES ? `${text} …` : text;
}
