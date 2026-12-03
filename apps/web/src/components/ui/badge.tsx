import type { ReactNode } from 'react';
import type { Badge as MoveBadgeKind } from '@chessbook/domain/explorer/badge';
import { Icon } from './icon';
import styles from './badge.module.css';

export type BadgeTone = 'neutral' | 'accent' | 'success' | 'danger' | 'info' | 'gem';

export interface BadgeProps {
  /** default 'neutral' */
  readonly tone?: BadgeTone;
  readonly icon?: ReactNode;
  readonly title?: string;
  readonly children: ReactNode;
}

/**
 * Small pill for counts and tags.
 *
 * @example <Badge tone="accent">12 due</Badge>
 */
export function Badge({ tone = 'neutral', icon, title, children }: BadgeProps) {
  return (
    <span className={`${styles.badge} ${styles[tone]}`} title={title}>
      {icon}
      {children}
    </span>
  );
}

/**
 * The explorer move annotations: `?!` (dubious), `?` (mistake), "Hidden gem".
 *
 * @example candidate.badges.map((badge) => <MoveBadge key={badge} badge={badge} />)
 */
export function MoveBadge({ badge }: { readonly badge: MoveBadgeKind }) {
  switch (badge) {
    case 'dubious':
      return (
        <span className={`${styles.glyph} ${styles.dubious}`} title="Dubious: clearly worse than the best move">
          ?!
        </span>
      );
    case 'mistake':
      return (
        <span className={`${styles.glyph} ${styles.mistake}`} title="Mistake: much worse than the best move">
          ?
        </span>
      );
    case 'hidden-gem':
      return (
        <Badge tone="gem" icon={<Icon name="gem" size={12} />} title="Rare move that scores well at your level">
          Hidden gem
        </Badge>
      );
    default: {
      const exhaustive: never = badge;
      return exhaustive;
    }
  }
}
