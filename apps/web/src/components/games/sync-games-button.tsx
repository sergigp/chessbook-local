import { syncButtonLabel } from '../../lib/game-review';
import { Button } from '../ui/button';
import styles from './games.module.css';

export interface SyncGamesButtonProps {
  readonly pending: boolean;
  readonly onSync: () => void;
}

/** The panel's sync button: its arrows spin while the sync runs. */
export function SyncGamesButton({ pending, onSync }: SyncGamesButtonProps) {
  return (
    <Button size="sm" variant="primary" icon={<SyncIcon spinning={pending} />} loading={pending} onClick={onSync}>
      {syncButtonLabel(pending)}
    </Button>
  );
}

function SyncIcon({ spinning }: { readonly spinning: boolean }) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      className={spinning ? styles.spin : undefined}
      aria-hidden
    >
      <path d="M20 12a8 8 0 01-14.3 4.9M4 12a8 8 0 0114.3-4.9" />
      <path d="M18.5 3v4.2h-4.2M5.5 21v-4.2h4.2" />
    </svg>
  );
}
