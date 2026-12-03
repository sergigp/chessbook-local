import type { ReactNode } from 'react';
import styles from './list-row.module.css';

/** `<ul>` wrapper with dividers between `ListRow`s. */
export function RowList({ children, label }: { readonly children: ReactNode; readonly label?: string }) {
  return (
    <ul className={styles.list} aria-label={label}>
      {children}
    </ul>
  );
}
