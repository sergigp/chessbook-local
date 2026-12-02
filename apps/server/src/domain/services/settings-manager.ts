import { Result } from 'better-result';
import { Username, type Settings, type SettingsPatch } from '@chessbook/domain/settings/settings';
import type { SettingsRepository } from '../../infrastructure/repositories/sqlite-settings-repository';

export interface SettingsManager {
  get(): Promise<Settings>;
  /** Applies a partial update; a `null` username clears it. */
  update(patch: SettingsPatch): Promise<Result<Settings, never>>;
  /**
   * Fills missing usernames from the given defaults (e.g. environment variables) while onboarding is not finished.
   * Values that are not valid usernames are ignored and returned in `ignored`; valid ones are trimmed.
   */
  seedUsernames(defaults: UsernameDefaults): Promise<{ ignored: (keyof UsernameDefaults)[] }>;
}

export interface UsernameDefaults {
  chesscomUsername?: string;
  lichessUsername?: string;
}

export function createSettingsManager(repository: SettingsRepository): SettingsManager {
  // Updates read, merge and save across awaits: run them one at a time so concurrent patches don't overwrite each other.
  let queue: Promise<unknown> = Promise.resolve();
  return {
    get: () => repository.get(),
    update: (patch) => {
      const next = queue.then(async () => {
        const settings = applyPatch(await repository.get(), patch);
        await repository.save(settings);
        return Result.ok(settings);
      });
      queue = next.catch(() => undefined);
      return next;
    },
    seedUsernames: async (defaults) => {
      const current = await repository.get();
      // Only before onboarding, so a username the user cleared later is not brought back.
      if (current.onboarded) return { ignored: [] };
      const ignored: (keyof UsernameDefaults)[] = [];
      const patch: SettingsPatch = {};
      for (const key of ['chesscomUsername', 'lichessUsername'] as const) {
        const value = defaults[key];
        if (current[key] !== undefined || value === undefined || value === '') continue;
        const parsed = Username.safeParse(value);
        if (parsed.success) patch[key] = parsed.data;
        else ignored.push(key);
      }
      if (Object.keys(patch).length > 0) await repository.save(applyPatch(current, patch));
      return { ignored };
    },
  };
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
