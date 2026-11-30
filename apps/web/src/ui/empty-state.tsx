import type { ReactNode } from 'react';
import styles from './empty-state.module.css';

export interface EmptyStateProps {
  readonly title: ReactNode;
  readonly description?: ReactNode;
  /** an `<Icon>` or illustration */
  readonly icon?: ReactNode;
  /** call to action, usually a `<Button>` */
  readonly action?: ReactNode;
}

/**
 * Centered "nothing here yet" block that points at the next action.
 *
 * @example <EmptyState title="No games synced" description="Add your Lichess username to review your games."
 *            action={<Button variant="primary">Open settings</Button>} />
 */
export function EmptyState({ title, description, icon, action }: EmptyStateProps) {
  return (
    <div className={styles.root}>
      {icon && <div className={styles.icon}>{icon}</div>}
      <h3 className={styles.title}>{title}</h3>
      {description && <p className={styles.description}>{description}</p>}
      {action && <div className={styles.action}>{action}</div>}
    </div>
  );
}
