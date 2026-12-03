import type { ReactNode } from 'react';
import { Icon } from '../ui/icon';
import styles from './board-layout.module.css';

const MODE_LABELS = { build: 'Building', practice: 'Practicing' } as const;

export interface ModeBannerProps {
  /** 'build' edits the repertoire; 'practice' only tests it */
  readonly mode: 'build' | 'practice';
  /** one line on what the mode does */
  readonly hint: ReactNode;
  /** right side, usually a link to the other mode */
  readonly action?: ReactNode;
}

/**
 * Coloured strip saying whether the board edits the repertoire or tests it.
 *
 * @example <SidePanel banner={<ModeBanner mode="build" hint="Moves you choose are saved" />} …>
 */
export function ModeBanner({ mode, hint, action }: ModeBannerProps) {
  return (
    <div className={styles.modeBanner} data-mode={mode} role="status">
      <span className={styles.modeIcon} aria-hidden>
        <Icon name={mode === 'build' ? 'plus' : 'check'} size={14} />
      </span>
      <span className={styles.modeText}>
        <strong className={styles.modeLabel}>{MODE_LABELS[mode]}</strong>
        <span className={styles.modeHint}>{hint}</span>
      </span>
      {action && <span className={styles.modeAction}>{action}</span>}
    </div>
  );
}
