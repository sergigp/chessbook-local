import { useCallback } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router';
import { PracticeMode } from '@chessbook/domain/practice/practice-mode';
import { RepertoireId } from '@chessbook/domain/repertoire/repertoire-id';
import { z } from 'zod';
import { Breadcrumb } from '../components/breadcrumb';
import { useRefreshPracticeCounts } from '../queries/practice';
import { useRepertoires } from '../queries/repertoires';
import { routes } from '../routes';
import { useSettings, useUpdateSettings } from '../queries/settings';
import type { StartPracticeRequest } from '../api/practice';
import { PracticeSessionView } from '../components/practice/practice-session-view';

/** Router state of a restarted session: a new value remounts it. */
const RestartState = z.object({ restart: z.number() });
type RestartState = z.infer<typeof RestartState>;

/**
 * `/practice?repertoireId=&mode=&all=&session=`: starts a session on mount (or resumes `session`), and keeps the
 * session id in the URL so a reload resumes it.
 */
export function PracticeScreen() {
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const refreshCounts = useRefreshPracticeCounts();
  const { settings, loaded } = useSettings();
  const updateSettings = useUpdateSettings();
  const repertoires = useRepertoires();

  const request: StartPracticeRequest = {
    repertoireId: RepertoireId.safeParse(params.get('repertoireId')).data,
    mode: PracticeMode.safeParse(params.get('mode')).data,
    all: params.get('all') === 'true' ? true : undefined,
  };
  const sessionId = params.get('session') ?? undefined;
  const restart = RestartState.safeParse(location.state).data?.restart ?? 0;
  const sessionKey = `${request.repertoireId ?? ''}|${request.mode ?? ''}|${String(request.all)}|${restart}`;

  const scopeLabel = useCallback(
    (repertoireId: string | undefined) => {
      const repertoire = repertoires.data?.find((candidate) => candidate.id === repertoireId);
      if (repertoire) return request.repertoireId ? repertoire.name : `${repertoire.name}, from all repertoires`;
      return request.repertoireId ? '' : 'All repertoires';
    },
    [repertoires.data, request.repertoireId],
  );

  const onStarted = useCallback(
    (id: string) =>
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          next.set('session', id);
          return next;
        },
        { replace: true, state: location.state },
      ),
    [setParams, location.state],
  );

  const startOver = (options: StartPracticeRequest) =>
    navigate(routes.practice(options), { replace: true, state: { restart: Date.now() } satisfies RestartState });

  const breadcrumb = <Breadcrumb items={[{ label: 'Home', to: routes.home() }, { label: 'Practice' }]} />;
  // the server applies the saved mode when the URL has none, so wait for settings only to read pause/animation
  if (!loaded && !sessionId) return breadcrumb;
  return (
    <>
      {breadcrumb}
      <PracticeSessionView
        key={sessionKey}
        sessionId={sessionId}
        request={{ ...request, mode: request.mode ?? settings.practiceMode }}
        settings={settings}
        scopeLabel={scopeLabel}
        onStarted={onStarted}
        onExit={() => {
          refreshCounts();
          void navigate(routes.home());
        }}
        onKeepPracticing={() => startOver({ repertoireId: request.repertoireId, mode: request.mode, all: true })}
        onRestart={(mode) => {
          updateSettings.mutate({ practiceMode: mode });
          startOver({ ...request, mode });
        }}
      />
    </>
  );
}
