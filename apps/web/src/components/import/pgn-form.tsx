import { useRef, useState, type DragEvent } from 'react';
import { Button } from '../ui/button';
import { Icon } from '../ui/icon';
import styles from './import.module.css';

export interface PgnFormProps {
  readonly pending: boolean;
  readonly onSubmit: (pgn: string) => void;
}

/** A PGN dropped, chosen as a file or pasted. */
export function PgnForm({ pending, onSubmit }: PgnFormProps) {
  const [pgn, setPgn] = useState('');
  const [fileName, setFileName] = useState<string | undefined>(undefined);
  const [dragging, setDragging] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const load = async (file: File | undefined) => {
    if (!file) return;
    setFileName(file.name);
    setPgn(await file.text());
  };
  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    void load(event.dataTransfer.files[0]);
  };

  return (
    <form
      className={styles.fields}
      onSubmit={(event) => {
        event.preventDefault();
        if (pgn.trim()) onSubmit(pgn);
      }}
    >
      <div
        className={styles.dropZone}
        data-dragging={dragging || undefined}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
      >
        <Icon name="book" size={22} />
        <p>
          {fileName ? (
            <>
              <strong>{fileName}</strong> loaded
            </>
          ) : (
            'Drop a .pgn file here'
          )}
        </p>
        <Button size="sm" onClick={() => input.current?.click()}>
          {fileName ? 'Choose another file' : 'Choose a file'}
        </Button>
        <input
          ref={input}
          type="file"
          aria-label="PGN file"
          accept=".pgn,application/x-chess-pgn,text/plain"
          hidden
          onChange={(event) => void load(event.target.files?.[0])}
        />
      </div>
      <label className={styles.label}>
        Or paste PGN
        <textarea
          className={styles.textarea}
          value={pgn}
          onChange={(event) => {
            setPgn(event.target.value);
            setFileName(undefined);
          }}
          placeholder={'1. e4 e5 2. Nf3 Nc6 (2... d6 3. d4) 3. Bc4 *'}
          rows={8}
          spellCheck={false}
        />
      </label>
      <div className={styles.submit}>
        <Button type="submit" variant="primary" loading={pending} disabled={!pgn.trim()}>
          {pending ? 'Importing…' : 'Import moves'}
        </Button>
      </div>
    </form>
  );
}
