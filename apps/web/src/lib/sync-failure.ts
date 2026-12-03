/** What a failed sync reported: the HTTP status when the server answered. */
export interface SyncFailure {
  readonly status?: number;
  readonly message: string;
}

/** The toast for a failed sync: a missing username (422) asks for one and offers the settings. */
export interface SyncFailureNotice {
  readonly message: string;
  readonly offerSettings: boolean;
}

export function syncFailureNotice(failure: SyncFailure): SyncFailureNotice {
  return failure.status === 422
    ? { message: 'Add a Lichess or Chess.com username to sync your games.', offerSettings: true }
    : { message: failure.message, offerSettings: false };
}
