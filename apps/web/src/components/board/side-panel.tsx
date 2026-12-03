import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Icon } from '../ui/icon';
import styles from './board-layout.module.css';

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
  /** strip above the header, usually a `<ModeBanner>` */
  readonly banner?: ReactNode;
  readonly children?: ReactNode;
}

/**
 * The right-hand panel: header with optional back button, title and actions; scrollable content; optional footer.
 *
 * @example <SidePanel title="Practicing moves" subtitle="12 due" onBack={() => navigate(-1)}>…</SidePanel>
 */
export function SidePanel({ title, subtitle, onBack, backTo, actions, footer, banner, children }: SidePanelProps) {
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
      {banner}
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
