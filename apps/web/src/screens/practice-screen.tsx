import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router';
import { PracticeMode } from '@chessbook/domain/practice/practice-mode';
import { api, unwrap } from '../api/http';
import { Breadcrumb } from '../components/breadcrumb';
import { queryKeys } from '../queries/query-keys';
import { routes } from '../routes';
import { useSettings, useUpdateSettings } from '../queries/settings';
import { httpPracticeApi, type StartPracticeRequest } from '../api/practice';
import { PracticeSessionView } from '../components/practice/practice-session-view';

interface RestartState {
  readonly restart?: number;
}

/**
 * `/practice?repertoireId=&mode=&all=&session=`: starts a session on mount (or resumes `session`), and keeps the
 * session id in the URL so a reload resumes it.
 */
export function PracticeScreen() {
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const client = useQueryClient();
  const { settings, loaded } = useSettings();
  const updateSettings = useUpdateSettings();
  const repertoires = useQuery({
    queryKey: queryKeys.repertoires(),
    queryFn: () => unwrap(api.api.repertoires.$get()),
  });

  const request: StartPracticeRequest = {
    repertoireId: params.get('repertoireId') ?? undefined,
    mode: PracticeMode.safeParse(params.get('mode')).data,
    all: params.get('all') === 'true' ? true : undefined,
  };
  const sessionId = params.get('session') ?? undefined;
  const restart = (location.state as RestartState | null)?.restart ?? 0;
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

  const onFinished = useCallback(() => {
    void client.invalidateQueries({ queryKey: queryKeys.practiceOverview() });
    void client.invalidateQueries({ queryKey: queryKeys.repertoires() });
  }, [client]);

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
        api={httpPracticeApi}
        sessionId={sessionId}
        request={{ ...request, mode: request.mode ?? settings.practiceMode }}
        settings={settings}
        scopeLabel={scopeLabel}
        onStarted={onStarted}
        onFinished={onFinished}
        onExit={() => {
          onFinished();
          navigate(routes.home());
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
