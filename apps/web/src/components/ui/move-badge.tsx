import type { Badge as MoveBadgeKind } from '@chessbook/domain/explorer/badge';
import { Badge } from './badge';
import { Icon } from './icon';
import styles from './badge.module.css';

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
