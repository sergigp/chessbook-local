import { createContext, Fragment, useContext } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router';
import { Icon } from '../ui/icon';
import styles from './app-layout.module.css';

export interface BreadcrumbItem {
  readonly label: string;
  /** link target; the last item is usually plain text */
  readonly to?: string;
}

/** The top bar's breadcrumb slot element (set by AppLayout). */
export const BreadcrumbSlot = createContext<HTMLElement | null>(null);

/**
 * Renders a breadcrumb into the app top bar from any screen.
 *
 * @example <Breadcrumb items={[{ label: 'White openings', to: routes.repertoire(id) }, { label: 'Build' }]} />
 */
export function Breadcrumb({ items }: { readonly items: readonly BreadcrumbItem[] }) {
  const slot = useContext(BreadcrumbSlot);
  if (!slot) return null;
  return createPortal(
    <nav aria-label="Breadcrumb">
      <ol className={styles.breadcrumb}>
        {items.map((item, index) => (
          <Fragment key={`${index}-${item.label}`}>
            {index > 0 && (
              <li aria-hidden className={styles.crumbSeparator}>
                <Icon name="chevron-right" size={14} />
              </li>
            )}
            <li className={styles.crumb}>
              {item.to ? (
                <Link to={item.to}>{item.label}</Link>
              ) : (
                <span aria-current={index === items.length - 1 ? 'page' : undefined}>{item.label}</span>
              )}
            </li>
          </Fragment>
        ))}
      </ol>
    </nav>,
    slot,
  );
}
