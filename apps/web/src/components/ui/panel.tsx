import type { HTMLAttributes, ReactNode } from 'react';
import styles from './panel.module.css';

export interface CardProps extends Omit<HTMLAttributes<HTMLElement>, 'title'> {
  /** heading inside the card */
  readonly title?: ReactNode;
  /** right side of the heading row */
  readonly actions?: ReactNode;
  /** 'raised' (default) sits on the page background; 'inset' sits inside a panel */
  readonly tone?: 'raised' | 'inset';
  /** remove the inner padding (for full-bleed lists) */
  readonly flush?: boolean;
}

/**
 * A titled surface grouping related content.
 *
 * @example <Card title="Daily tasks" actions={<Badge>3 day streak</Badge>}>…</Card>
 */
export function Card({ title, actions, tone = 'raised', flush, className, children, ...rest }: CardProps) {
  return (
    <section
      className={[styles.card, styles[tone], flush ? styles.flush : '', className ?? ''].filter(Boolean).join(' ')}
      {...rest}
    >
      {(title || actions) && (
        <header className={styles.header}>
          {title && <h3 className={styles.title}>{title}</h3>}
          {actions && <div className={styles.actions}>{actions}</div>}
        </header>
      )}
      {children}
    </section>
  );
}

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
