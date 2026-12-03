import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Icon } from './icon';
import styles from './list-row.module.css';

export interface ListRowProps {
  /** main text, e.g. a SAN move or a repertoire name */
  readonly title: ReactNode;
  /** muted second line */
  readonly description?: ReactNode;
  /** left slot (icon, side swatch, move number) */
  readonly leading?: ReactNode;
  /** right-side meta (percentages, bars, badges) */
  readonly meta?: ReactNode;
  /** show the chevron (default: when clickable) */
  readonly chevron?: boolean;
  /** highlighted row (e.g. move already in repertoire) */
  readonly selected?: boolean;
  readonly disabled?: boolean;
  /** makes the row a button… */
  readonly onClick?: () => void;
  /** …or a link */
  readonly to?: string;
}

/**
 * Chessbook-style clickable row. Stack them inside a `<RowList>`.
 *
 * @example
 * <RowList>
 *   <ListRow title="e4" description="King's Pawn Opening" meta={<WdlBar results={peer} />} onClick={() => play('e2e4')} />
 * </RowList>
 */
export function ListRow({ title, description, leading, meta, chevron, selected, disabled, onClick, to }: ListRowProps) {
  const interactive = Boolean(onClick || to) && !disabled;
  const content = (
    <>
      {leading && <span className={styles.leading}>{leading}</span>}
      <span className={styles.text}>
        <span className={styles.title}>{title}</span>
        {description && <span className={styles.description}>{description}</span>}
      </span>
      {meta && <span className={styles.meta}>{meta}</span>}
      {(chevron ?? interactive) && (
        <span className={styles.chevron}>
          <Icon name="chevron-right" size={16} />
        </span>
      )}
    </>
  );
  const className = [styles.row, interactive ? styles.interactive : '', selected ? styles.selected : '']
    .filter(Boolean)
    .join(' ');
  if (to && !disabled) {
    return (
      <li>
        <Link to={to} className={className} aria-current={selected || undefined}>
          {content}
        </Link>
      </li>
    );
  }
  if (onClick) {
    return (
      <li>
        <button type="button" className={className} onClick={onClick} disabled={disabled} aria-pressed={selected}>
          {content}
        </button>
      </li>
    );
  }
  return (
    <li>
      <div className={className}>{content}</div>
    </li>
  );
}

/** `<ul>` wrapper with dividers between `ListRow`s. */
export function RowList({ children, label }: { readonly children: ReactNode; readonly label?: string }) {
  return (
    <ul className={styles.list} aria-label={label}>
      {children}
    </ul>
  );
}
