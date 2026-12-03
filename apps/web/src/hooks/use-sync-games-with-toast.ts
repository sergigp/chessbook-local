import { useNavigate } from 'react-router';
import { ApiError } from '../api/http';
import { syncFailureNotice } from '../lib/sync-failure';
import { syncMessage } from '../lib/sync-message';
import { useSyncGames } from '../queries/games';
import { routes } from '../routes';
import { useToast } from './use-toast';

/** A sync of my games that reports itself in a toast. */
export interface SyncGamesWithToast {
  readonly isPending: boolean;
  readonly run: () => void;
}

/** Syncs my games with a toast summarising the SyncReport; a missing username links to settings. */
export function useSyncGamesWithToast(): SyncGamesWithToast {
  const toast = useToast();
  const navigate = useNavigate();
  const sync = useSyncGames();
  const run = () =>
    sync.mutate(undefined, {
      onSuccess: (report) =>
        toast.show(syncMessage(report), { tone: report.errors.length ? 'danger' : 'success', duration: 6000 }),
      onError: (error) => {
        const notice = syncFailureNotice({
          status: error instanceof ApiError ? error.status : undefined,
          message: error.message,
        });
        toast.show(notice.message, {
          tone: 'danger',
          action: notice.offerSettings
            ? { label: 'Open settings', onClick: () => navigate(routes.settings()) }
            : undefined,
        });
      },
    });
  return { isPending: sync.isPending, run };
}
