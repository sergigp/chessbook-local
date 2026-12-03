import { Link } from 'react-router';
import { routes } from '../../routes';
import { EmptyState } from '../ui/empty-state';
import { Icon } from '../ui/icon';
import styles from './games.module.css';

/** Shown instead of the review while no game account is set. */
export function ConnectAccountsNotice() {
  return (
    <EmptyState
      icon={<Icon name="book" size={28} />}
      title="Connect your accounts"
      description="Add your Lichess or Chess.com username in Settings. Your recent games are then checked against your repertoires."
      action={
        <Link to={routes.settings()} className={styles.linkButton}>
          Open settings
        </Link>
      }
    />
  );
}
