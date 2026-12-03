import type { KeyboardEvent, ReactNode } from 'react';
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

export interface SegmentedProps<T extends string> {
  readonly options: readonly { readonly id: T; readonly label: ReactNode }[];
  readonly value: T;
  readonly onChange: (id: T) => void;
  readonly label?: string;
  /** default 'md' */
  readonly size?: 'sm' | 'md';
}

/**
 * Compact pill switch for mutually exclusive options (practice mode, coverage depth).
 *
 * @example <Segmented options={[{ id: 'white', label: 'White' }, { id: 'black', label: 'Black' }]} value={side} onChange={setSide} />
 */
export function Segmented<T extends string>({ options, value, onChange, label, size = 'md' }: SegmentedProps<T>) {
  return (
    <div className={`${styles.segmented} ${styles[size]}`} role="radiogroup" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          role="radio"
          aria-checked={option.id === value}
          tabIndex={option.id === value ? 0 : -1}
          className={styles.segment}
          onClick={() => onChange(option.id)}
          onKeyDown={(event) => moveFocus(event, options, value, onChange)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

function moveFocus<T extends string>(
  event: KeyboardEvent<HTMLButtonElement>,
  items: readonly { readonly id: T }[],
  value: T,
  onChange: (id: T) => void,
): void {
  const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
  if (step === 0) return;
  event.preventDefault();
  event.stopPropagation();
  const index = items.findIndex((item) => item.id === value);
  const next = items[(index + step + items.length) % items.length];
  if (!next) return;
  onChange(next.id);
  const siblings = event.currentTarget.parentElement?.querySelectorAll('button');
  siblings?.[items.indexOf(next)]?.focus();
}
