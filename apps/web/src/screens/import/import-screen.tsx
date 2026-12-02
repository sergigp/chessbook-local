import { isLichessStudyUrl } from '@chessbook/domain/repertoire/lichess-study-url';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState, type DragEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { api, ApiError, unwrap } from '../../app/api-client';
import { Breadcrumb } from '../../app/breadcrumb';
import { queryKeys } from '../../app/query-keys';
import { routes } from '../../app/routes';
import { useSettings } from '../../app/use-settings';
import { Button } from '../../ui/button';
import { Icon } from '../../ui/icon';
import { NumberStepper } from '../../ui/number-stepper';
import { Segmented } from '../../ui/tabs';
import { importFromGames, importPgn, importStudy, type GamesSource, type ImportOutcome } from './import-api';
import styles from './import.module.css';

type Source = 'pgn' | 'study' | 'games';

const SOURCES: readonly { readonly id: Source; readonly title: string; readonly description: string }[] = [
  { id: 'pgn', title: 'PGN file', description: 'Games and variations from a file or pasted text' },
  { id: 'study', title: 'Lichess study', description: 'Every chapter of a public study' },
  { id: 'games', title: 'Your games', description: 'The moves you play most on Lichess and Chess.com' },
];

/** `/repertoires/:id/import`: add moves from a PGN, a Lichess study or my own games. */
export function ImportScreen() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const client = useQueryClient();
  const repertoires = useQuery({
    queryKey: queryKeys.repertoires(),
    queryFn: () => unwrap(api.api.repertoires.$get()),
  });
  const repertoire = repertoires.data?.find((candidate) => candidate.id === id);
  const [source, setSource] = useState<Source>('pgn');
  const [phase, setPhase] = useState<'syncing' | 'building' | undefined>(undefined);

  const run = useMutation({
    mutationFn: (task: () => Promise<ImportOutcome>) => task(),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: queryKeys.repertoires() });
      void client.invalidateQueries({ queryKey: queryKeys.practiceOverview() });
      void client.invalidateQueries({ queryKey: queryKeys.gamesReview() });
    },
    onSettled: () => setPhase(undefined),
  });

  const name = repertoire?.name ?? 'Repertoire';
  return (
    <div className={styles.page}>
      <Breadcrumb
        items={[{ label: 'Home', to: routes.home() }, { label: name, to: routes.repertoire(id) }, { label: 'Import' }]}
      />
      <header className={styles.header}>
        <h1 className={styles.title}>Import moves</h1>
        <p className={styles.lead}>
          Moves for {repertoire ? (repertoire.side === 'white' ? 'White' : 'Black') : 'your side'} are added to{' '}
          <strong>{name}</strong>. Moves you already have are kept, and different choices are kept as alternatives.
        </p>
      </header>

      {run.data ? (
        <ImportResult
          outcome={run.data}
          onRepertoire={() => navigate(routes.repertoire(id))}
          onBuild={() => navigate(routes.build(id))}
          onAgain={() => run.reset()}
        />
      ) : (
        <>
          <div className={styles.sources} role="radiogroup" aria-label="Import from">
            {SOURCES.map((option) => (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={source === option.id}
                className={styles.source}
                onClick={() => {
                  setSource(option.id);
                  run.reset();
                }}
                disabled={run.isPending}
              >
                <span className={styles.sourceTitle}>{option.title}</span>
                <span className={styles.sourceDescription}>{option.description}</span>
              </button>
            ))}
          </div>
          <section className={styles.form}>
            {source === 'pgn' && (
              <PgnForm pending={run.isPending} onSubmit={(pgn) => run.mutate(() => importPgn(id, pgn))} />
            )}
            {source === 'study' && (
              <StudyForm pending={run.isPending} onSubmit={(url) => run.mutate(() => importStudy(id, url))} />
            )}
            {source === 'games' && (
              <GamesForm
                pending={run.isPending}
                phase={phase}
                onSubmit={(gamesSource, minGames) =>
                  run.mutate(() => importFromGames(id, gamesSource, minGames, setPhase))
                }
              />
            )}
            {run.error && <ImportError error={run.error} source={source} />}
          </section>
        </>
      )}
    </div>
  );
}

function PgnForm({ pending, onSubmit }: { readonly pending: boolean; readonly onSubmit: (pgn: string) => void }) {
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

function StudyForm({ pending, onSubmit }: { readonly pending: boolean; readonly onSubmit: (url: string) => void }) {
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

function GamesForm({
  pending,
  phase,
  onSubmit,
}: {
  readonly pending: boolean;
  readonly phase?: 'syncing' | 'building';
  readonly onSubmit: (source: GamesSource, minGames: number) => void;
}) {
  const { settings, loaded } = useSettings();
  const [source, setSource] = useState<GamesSource>('all');
  const [minGames, setMinGames] = useState(3);
  const connected = Boolean(settings.lichessUsername || settings.chesscomUsername);
  if (loaded && !connected) {
    return (
      <div className={styles.fields}>
        <p className={styles.help}>
          Add your Lichess or Chess.com username first, then come back to build this repertoire from your games.
        </p>
        <Link to={routes.settings()} className={styles.linkButton}>
          Open settings
        </Link>
      </div>
    );
  }
  const sources = [
    { id: 'all' as const, label: 'Both' },
    ...(settings.lichessUsername ? [{ id: 'lichess' as const, label: `Lichess (${settings.lichessUsername})` }] : []),
    ...(settings.chesscomUsername
      ? [{ id: 'chesscom' as const, label: `Chess.com (${settings.chesscomUsername})` }]
      : []),
  ];
  return (
    <form
      className={styles.fields}
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit(source, minGames);
      }}
    >
      <div className={styles.label}>
        Games from
        <Segmented label="Games from" options={sources} value={source} onChange={setSource} />
      </div>
      <NumberStepper
        label="Minimum games"
        description={`Only moves you or your opponents played in at least ${minGames} ${minGames === 1 ? 'game' : 'games'}`}
        value={minGames}
        min={1}
        max={50}
        onChange={setMinGames}
      />
      <p className={styles.help}>
        Your recent games are fetched first. At your turn the move you play most is added; at your opponent’s turn every
        reply that reached the minimum.
      </p>
      <div className={styles.submit}>
        <Button type="submit" variant="primary" loading={pending}>
          {phase === 'syncing'
            ? 'Fetching your games…'
            : phase === 'building'
              ? 'Building your repertoire…'
              : 'Import from my games'}
        </Button>
      </div>
    </form>
  );
}

function ImportResult({
  outcome,
  onRepertoire,
  onBuild,
  onAgain,
}: {
  readonly outcome: ImportOutcome;
  readonly onRepertoire: () => void;
  readonly onBuild: () => void;
  readonly onAgain: () => void;
}) {
  const stats =
    outcome.kind === 'pgn'
      ? [
          { label: 'Games read', value: outcome.report.gamesRead },
          { label: 'Moves added', value: outcome.report.movesAdded },
          { label: 'Alternatives kept', value: outcome.report.conflicts },
        ]
      : [
          { label: 'New games fetched', value: outcome.sync.added },
          { label: 'Moves added', value: outcome.delta.added },
        ];
  const added = outcome.kind === 'pgn' ? outcome.report.movesAdded : outcome.delta.added;
  const errors = outcome.kind === 'pgn' ? outcome.report.errors : outcome.sync.errors;
  return (
    <section className={styles.result} aria-live="polite">
      <h2 className={styles.resultTitle}>
        {added > 0 ? `${added} ${added === 1 ? 'move' : 'moves'} added` : 'No new moves'}
      </h2>
      {added === 0 && (
        <p className={styles.help}>
          {outcome.kind === 'pgn'
            ? 'Every move in this PGN is already in your repertoire, or none of them are for your side.'
            : 'No move reached the minimum number of games. Try a lower minimum.'}
        </p>
      )}
      <dl className={styles.stats}>
        {stats.map((stat) => (
          <div key={stat.label} className={styles.stat}>
            <dt>{stat.label}</dt>
            <dd>{stat.value}</dd>
          </div>
        ))}
      </dl>
      {errors.length > 0 && (
        <details className={styles.errors}>
          <summary>
            {errors.length} {errors.length === 1 ? 'problem' : 'problems'} while importing
          </summary>
          <ul>
            {errors.map((error, index) => (
              <li key={index}>{error}</li>
            ))}
          </ul>
        </details>
      )}
      <div className={styles.resultActions}>
        <Button variant="primary" onClick={onRepertoire}>
          Back to the repertoire
        </Button>
        <Button onClick={onBuild}>Open the builder</Button>
        <Button variant="ghost" onClick={onAgain}>
          Import more
        </Button>
      </div>
    </section>
  );
}

function ImportError({ error, source }: { readonly error: Error; readonly source: Source }) {
  const noUsername = error instanceof ApiError && error.status === 422 && /username/i.test(error.message);
  const studyFailed = source === 'study' && error instanceof ApiError && error.status >= 500;
  return (
    <p className={styles.error} role="alert">
      {studyFailed
        ? 'Lichess did not return this study. Check the URL and that the study is public or unlisted.'
        : error.message}
      {noUsername && (
        <>
          {' '}
          <Link to={routes.settings()}>Open settings</Link>
        </>
      )}
    </p>
  );
}
