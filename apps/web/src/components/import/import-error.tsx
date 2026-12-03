import { Link } from 'react-router';
import { ApiError } from '../../api/http';
import { importErrorNotice, type ImportSource } from '../../lib/import-copy';
import { routes } from '../../routes';
import styles from './import.module.css';

export interface ImportErrorProps {
  readonly error: Error;
  readonly source: ImportSource;
}

/** Why an import failed, with a link to the settings when a username is missing. */
export function ImportError({ error, source }: ImportErrorProps) {
  const notice = importErrorNotice(
    { status: error instanceof ApiError ? error.status : undefined, message: error.message },
    source,
  );
  return (
    <p className={styles.error} role="alert">
      {notice.message}
      {notice.offerSettings && (
        <>
          {' '}
          <Link to={routes.settings()}>Open settings</Link>
        </>
      )}
    </p>
  );
}
