import type { ReactNode } from 'react';
import styles from './panel.module.css';

/** A labelled group inside a side panel (no surface): small heading + content. */
export function PanelSection({
  title,
  actions,
  children,
}: {
  readonly title?: ReactNode;
  readonly actions?: ReactNode;
  readonly children?: ReactNode;
}) {
  return (
    <section className={styles.section}>
      {(title || actions) && (
        <header className={styles.sectionHeader}>
          {title && <h3 className={styles.sectionTitle}>{title}</h3>}
          {actions}
        </header>
      )}
      {children}
    </section>
  );
}
