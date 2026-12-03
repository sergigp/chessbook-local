import { useState } from 'react';
import { isLichessStudyUrl } from '@chessbook/domain/repertoire/lichess-study-url';
import { Button } from '../ui/button';
import styles from './import.module.css';

export interface StudyFormProps {
  readonly pending: boolean;
  readonly onSubmit: (url: string) => void;
}

/** The URL of a Lichess study or one of its chapters. */
export function StudyForm({ pending, onSubmit }: StudyFormProps) {
  const [url, setUrl] = useState('');
  const valid = isLichessStudyUrl(url);
  return (
    <form
      className={styles.fields}
      onSubmit={(event) => {
        event.preventDefault();
        if (valid) onSubmit(url.trim());
      }}
    >
      <label className={styles.label}>
        Study URL
        <input
          className={styles.input}
          type="url"
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          placeholder="https://lichess.org/study/abcd1234"
          autoFocus
        />
      </label>
      <p className={styles.help}>The study must be public or unlisted. A chapter URL imports only that chapter.</p>
      <div className={styles.submit}>
        <Button type="submit" variant="primary" loading={pending} disabled={!valid}>
          {pending ? 'Importing…' : 'Import study'}
        </Button>
      </div>
    </form>
  );
}
