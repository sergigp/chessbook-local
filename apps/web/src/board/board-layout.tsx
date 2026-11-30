import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Icon } from '../ui/icon';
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

export interface SidePanelProps {
  readonly title: ReactNode;
  /** small line under the title */
  readonly subtitle?: ReactNode;
  /** back button handler… */
  readonly onBack?: () => void;
  /** …or link target */
  readonly backTo?: string;
  /** right side of the header (icon buttons, counters) */
  readonly actions?: ReactNode;
  /** sticky bottom area (primary actions) */
  readonly footer?: ReactNode;
  readonly children?: ReactNode;
}

/**
 * The right-hand panel: header with optional back button, title and actions; scrollable content; optional footer.
 *
 * @example <SidePanel title="Practicing moves" subtitle="12 due" onBack={() => navigate(-1)}>…</SidePanel>
 */
export function SidePanel({ title, subtitle, onBack, backTo, actions, footer, children }: SidePanelProps) {
  const back = backTo ? (
    <Link to={backTo} className={styles.back} aria-label="Back">
      <Icon name="chevron-left" />
    </Link>
  ) : onBack ? (
    <button type="button" className={styles.back} onClick={onBack} aria-label="Back">
      <Icon name="chevron-left" />
    </button>
  ) : undefined;
  return (
    <div className={styles.panel}>
      <header className={styles.panelHeader}>
        {back}
        <div className={styles.titles}>
          <h2 className={styles.title}>{title}</h2>
          {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
        </div>
        {actions && <div className={styles.actions}>{actions}</div>}
      </header>
      <div className={styles.panelBody}>{children}</div>
      {footer && <footer className={styles.panelFooter}>{footer}</footer>}
    </div>
  );
}
