import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { DEFAULT_SETTINGS, type Settings, type SettingsPatch } from '@chessbook/domain/settings/settings';
import { api, unwrap } from './api-client';
import { queryKeys } from './query-keys';

/**
 * Server settings. `settings` falls back to the defaults while loading, so boards and sounds never wait on it.
 *
 * @example const { settings } = useSettings(); <Chessboard animation={settings.animation} … />
 */
export function useSettings(): { settings: Settings; loaded: boolean } {
  const query = useQuery({
    queryKey: queryKeys.settings(),
    queryFn: () => unwrap(api.api.settings.$get()),
  });
  return { settings: query.data ?? DEFAULT_SETTINGS, loaded: query.isSuccess };
}

/**
 * Optimistic settings patch (the cache updates at once, rolls back on error).
 *
 * @example const update = useUpdateSettings(); update.mutate({ sound: false });
 */
export function useUpdateSettings() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (patch: SettingsPatch) => unwrap(api.api.settings.$patch({ json: patch })),
    onMutate: async (patch) => {
      await client.cancelQueries({ queryKey: queryKeys.settings() });
      const previous = client.getQueryData<Settings>(queryKeys.settings());
      if (previous) client.setQueryData<Settings>(queryKeys.settings(), applyPatch(previous, patch));
      return { previous };
    },
    onError: (_error, _patch, context) => {
      if (context?.previous) client.setQueryData(queryKeys.settings(), context.previous);
    },
    onSuccess: (settings) => client.setQueryData(queryKeys.settings(), settings),
  });
}

function applyPatch(settings: Settings, patch: SettingsPatch): Settings {
  const { lichessUsername, chesscomUsername, ...rest } = patch;
  return {
    ...settings,
    ...rest,
    lichessUsername: lichessUsername === undefined ? settings.lichessUsername : (lichessUsername ?? undefined),
    chesscomUsername: chesscomUsername === undefined ? settings.chesscomUsername : (chesscomUsername ?? undefined),
  };
}
