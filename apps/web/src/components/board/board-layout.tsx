import type { ReactNode } from 'react';
import styles from './board-layout.module.css';

export interface BoardLayoutProps {
  /** usually a `<Chessboard>`; it is given a square cell */
  readonly board: ReactNode;
  /** usually an `<EvalBar>`; drawn to the left of the board at the board's height */
  readonly evalBar?: ReactNode;
  /** under the board, same width: opening name, move list, actions */
  readonly underBoard?: ReactNode;
  /** right column, usually a `<SidePanel>` */
  readonly panel: ReactNode;
}

/**
 * Chessbook's screen frame: board column on the left (as big as the height allows), scrollable panel on the right.
 * Stacks vertically below 900 px. Must be rendered directly inside the app shell's main area (it fills it).
 *
 * @example
 * <BoardLayout
 *   board={<Chessboard epd={epd} onMove={play} />}
 *   evalBar={<EvalBar cp={evaluation.cp} mate={evaluation.mate} orientation="white" />}
 *   underBoard={<MoveList sans={sans} currentPly={ply} onSelectPly={setPly} />}
 *   panel={<SidePanel title="Choose a move" backTo={routes.home()}>…</SidePanel>}
 * />
 */
export function BoardLayout({ board, evalBar, underBoard, panel }: BoardLayoutProps) {
  return (
    <div className={styles.layout}>
      <section className={styles.boardColumn} aria-label="Board">
        <div className={styles.stage} data-eval={evalBar ? '' : undefined}>
          {evalBar && <div className={styles.evalCell}>{evalBar}</div>}
          <div className={styles.boardCell}>{board}</div>
        </div>
        {underBoard && <div className={styles.under}>{underBoard}</div>}
      </section>
      <aside className={styles.panelColumn}>{panel}</aside>
    </div>
  );
}
