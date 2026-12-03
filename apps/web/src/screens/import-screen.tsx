import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { Breadcrumb } from '../components/breadcrumb';
import { GamesForm } from '../components/import/games-form';
import { ImportError } from '../components/import/import-error';
import { ImportResult } from '../components/import/import-result';
import { PgnForm } from '../components/import/pgn-form';
import { StudyForm } from '../components/import/study-form';
import { IMPORT_SOURCES, repertoireSideName, type ImportSource } from '../lib/import-copy';
import { useImportRepertoire, type ImportPhase, type ImportRequest } from '../queries/imports';
import { useRepertoires } from '../queries/repertoires';
import { routes } from '../routes';
import styles from './import-screen.module.css';

/** `/repertoires/:id/import`: add moves from a PGN, a Lichess study or my own games. */
export function ImportScreen() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const repertoires = useRepertoires();
  const repertoire = repertoires.data?.find((candidate) => candidate.id === id);
  const [source, setSource] = useState<ImportSource>('pgn');
  const [phase, setPhase] = useState<ImportPhase | undefined>(undefined);

  const run = useImportRepertoire(id);
  const start = (request: ImportRequest) => run.mutate(request, { onSettled: () => setPhase(undefined) });

  const name = repertoire?.name ?? 'Repertoire';
  return (
    <div className={styles.page}>
      <Breadcrumb
        items={[{ label: 'Home', to: routes.home() }, { label: name, to: routes.repertoire(id) }, { label: 'Import' }]}
      />
      <header className={styles.header}>
        <h1 className={styles.title}>Import moves</h1>
        <p className={styles.lead}>
          Moves for {repertoireSideName(repertoire?.side)} are added to <strong>{name}</strong>. Moves you already have
          are kept, and different choices are kept as alternatives.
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
            {IMPORT_SOURCES.map((option) => (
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
            {source === 'pgn' && <PgnForm pending={run.isPending} onSubmit={(pgn) => start({ kind: 'pgn', pgn })} />}
            {source === 'study' && (
              <StudyForm pending={run.isPending} onSubmit={(url) => start({ kind: 'study', studyUrl: url })} />
            )}
            {source === 'games' && (
              <GamesForm
                pending={run.isPending}
                phase={phase}
                onSubmit={(gamesSource, minGames) =>
                  start({ kind: 'games', source: gamesSource, minGames, onPhase: setPhase })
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
