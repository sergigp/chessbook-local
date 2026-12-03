import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { DEFAULT_SETTINGS, Settings } from '@chessbook/domain/settings/settings';
import type { SettingsPatch } from '@chessbook/domain/settings/settings-patch';
import { getSettings, updateSettings } from '../api/settings';

export const settingsKeys = {
  all: () => ['settings'] as const,
};

/**
 * Server settings. `settings` falls back to the defaults while loading, so boards and sounds never wait on it.
 *
 * @example const { settings } = useSettings(); <Chessboard animation={settings.animation} … />
 */
export function useSettings(): { settings: Settings; loaded: boolean } {
  const query = useQuery({ queryKey: settingsKeys.all(), queryFn: getSettings });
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
    mutationFn: updateSettings,
    onMutate: async (patch: SettingsPatch) => {
      await client.cancelQueries({ queryKey: settingsKeys.all() });
      const previous = client.getQueryData<Settings>(settingsKeys.all());
      if (previous) client.setQueryData<Settings>(settingsKeys.all(), applyPatch(previous, patch));
      return { previous };
    },
    onError: (_error, _patch, context) => {
      if (context?.previous) client.setQueryData(settingsKeys.all(), context.previous);
    },
    onSuccess: (settings) => client.setQueryData(settingsKeys.all(), settings),
  });
}

/** The settings as the server will store them; an invalid patch (the server rejects it) changes nothing. */
function applyPatch(settings: Settings, patch: SettingsPatch): Settings {
  const { lichessUsername, chesscomUsername, ...rest } = patch;
  const patched = Settings.safeParse({
    ...settings,
    ...rest,
    lichessUsername: lichessUsername === undefined ? settings.lichessUsername : (lichessUsername ?? undefined),
    chesscomUsername: chesscomUsername === undefined ? settings.chesscomUsername : (chesscomUsername ?? undefined),
  });
  return patched.success ? patched.data : settings;
}
