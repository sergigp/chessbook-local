import { Result } from 'better-result';
import type { Settings, SettingsPatch } from '@chessbook/domain/settings/settings';
import type { SettingsRepository } from '../../infrastructure/repositories/sqlite-settings-repository';

export interface SettingsManager {
  get(): Promise<Settings>;
  /** Applies a partial update; a `null` username clears it. */
  update(patch: SettingsPatch): Promise<Result<Settings, never>>;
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
