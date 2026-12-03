import type { ReactNode } from 'react';
import { moveFocus } from './move-focus';
import styles from './tabs.module.css';

export interface TabItem<T extends string> {
  readonly id: T;
  readonly label: ReactNode;
  /** small count after the label */
  readonly count?: number;
}

export interface TabsProps<T extends string> {
  readonly items: readonly TabItem<T>[];
  readonly value: T;
  readonly onChange: (id: T) => void;
  readonly label?: string;
}

/**
 * Underlined tabs for switching views (Build / Browse / Settings). ←/→ move between tabs when focused.
 *
 * @example <Tabs items={[{ id: 'build', label: 'Build' }, { id: 'browse', label: 'Browse' }]} value={tab} onChange={setTab} />
 */
export function Tabs<T extends string>({ items, value, onChange, label }: TabsProps<T>) {
  return (
    <div className={styles.tabs} role="tablist" aria-label={label}>
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          role="tab"
          aria-selected={item.id === value}
          tabIndex={item.id === value ? 0 : -1}
          className={styles.tab}
          onClick={() => onChange(item.id)}
          onKeyDown={(event) => moveFocus(event, items, value, onChange)}
        >
          {item.label}
          {item.count !== undefined && <span className={styles.count}>{item.count}</span>}
        </button>
      ))}
    </div>
  );
}
