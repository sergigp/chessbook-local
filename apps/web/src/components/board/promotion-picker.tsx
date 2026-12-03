import type { Side } from '@chessbook/domain/chess/side';
import type { PromotionRole } from '../../lib/board-position';
import styles from './chessboard.module.css';

export interface PromotionPickerProps {
  /** promotion square, e.g. `e8` */
  readonly square: string;
  readonly color: Side;
  readonly orientation: Side;
  /** undefined = cancelled */
  readonly onChoose: (role: PromotionRole | undefined) => void;
}

const ROLES: readonly PromotionRole[] = ['queen', 'knight', 'rook', 'bishop'];

/** Four pieces stacked from the promotion square towards the centre; clicking outside cancels. */
export function PromotionPicker({ square, color, orientation, onChoose }: PromotionPickerProps) {
  const file = square.charCodeAt(0) - 97;
  const column = orientation === 'white' ? file : 7 - file;
  const atTop = (square[1] === '8') === (orientation === 'white');
  return (
    <div className={styles.promotionBackdrop} onClick={() => onChoose(undefined)} role="presentation">
      <div
        className={`cg-wrap ${styles.promotion}`}
        style={{
          left: `${column * 12.5}%`,
          ...(atTop ? { top: 0 } : { bottom: 0, flexDirection: 'column-reverse' }),
        }}
        role="dialog"
        aria-label="Choose promotion piece"
      >
        {ROLES.map((role) => (
          <button
            key={role}
            type="button"
            className={styles.promotionChoice}
            aria-label={role}
            onClick={(event) => {
              event.stopPropagation();
              onChoose(role);
            }}
          >
            <span ref={(slot) => slot?.replaceChildren(pieceElement(role, color))} className={styles.pieceSlot} />
          </button>
        ))}
      </div>
    </div>
  );
}

/** chessground's piece sprites are styled on a `<piece>` tag, which React warns about: create it imperatively. */
function pieceElement(role: PromotionRole, color: Side): HTMLElement {
  const piece = document.createElement('piece');
  piece.className = `${role} ${color}`;
  return piece;
}
