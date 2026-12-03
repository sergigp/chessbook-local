import { toMoveRows, type MoveCell } from '../../lib/move-rows';
import styles from './move-list.module.css';

export interface MoveListProps {
  /** SAN of the line from the initial position (or from `startPly`) */
  readonly sans: readonly string[];
  /** ply currently on the board (0 = before the first move); that move is highlighted */
  readonly currentPly: number;
  /** jump to a ply; omit for a read-only list */
  readonly onSelectPly?: (ply: number) => void;
  /** append a `＿` slot for the move being asked (practice) */
  readonly placeholder?: boolean;
  /** opening name shown above the moves */
  readonly openingName?: string;
  /** ECO code shown before the opening name */
  readonly eco?: string;
  /** ply the line starts from, default 0 */
  readonly startPly?: number;
}

/**
 * Inline numbered move list: `1. e4 e5 2. Nf3 ＿`, with the opening name above it.
 *
 * @example <MoveList sans={['e4', 'e5', 'Nf3']} currentPly={ply} onSelectPly={setPly} openingName="King's Knight Opening" />
 */
export function MoveList({ sans, currentPly, onSelectPly, placeholder, openingName, eco, startPly }: MoveListProps) {
  const rows = toMoveRows(sans, { placeholder, startPly });
  const cell = (move: MoveCell | undefined) => {
    if (!move) return <span className={styles.ellipsis}>…</span>;
    if (move.placeholder) {
      return (
        <span className={styles.placeholder} aria-label="Your move">
          {move.san}
        </span>
      );
    }
    const current = move.ply === currentPly;
    return onSelectPly ? (
      <button
        type="button"
        className={styles.move}
        aria-current={current ? 'step' : undefined}
        onClick={() => onSelectPly(move.ply)}
      >
        {move.san}
      </button>
    ) : (
      <span className={styles.move} aria-current={current ? 'step' : undefined}>
        {move.san}
      </span>
    );
  };
  return (
    <div className={styles.root}>
      {openingName && (
        <p className={styles.opening}>
          {eco && <span className={styles.eco}>{eco}</span>}
          {openingName}
        </p>
      )}
      {rows.length === 0 ? (
        <p className={styles.empty}>Starting position</p>
      ) : (
        <ol className={styles.moves} aria-label="Moves">
          {rows.map((row) => (
            <li key={row.moveNumber} className={styles.row}>
              <span className={styles.number}>{row.moveNumber}.</span>
              {cell(row.white)}
              {row.black && cell(row.black)}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
