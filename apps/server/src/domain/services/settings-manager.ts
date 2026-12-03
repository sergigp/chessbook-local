import type { Settings } from '@chessbook/domain/settings/settings';
import type { Username } from '@chessbook/domain/settings/username';
import type { SettingsRepository } from '../../infrastructure/repositories/sqlite-settings-repository';
import type { Transactor } from '../../infrastructure/shared/transactor';
import { applySettingsUpdate, type SettingsUpdate } from '../settings/settings-update';
import { settingsOrDefaults } from '../settings/stored-settings';

export interface UsernameSeeds {
  readonly chesscomUsername?: Username | undefined;
  readonly lichessUsername?: Username | undefined;
}

const USERNAME_FIELDS = ['chesscomUsername', 'lichessUsername'] as const;

export interface SettingsManager {
  get(): Promise<Settings>;
  /** Applies a partial update; concurrent updates each see the previous one, so no field is lost. */
  update(update: SettingsUpdate): Promise<Settings>;
  /**
   * Fills missing usernames from the given seeds (e.g. environment variables) while onboarding is not finished, so a
   * username the user cleared later is not brought back.
   */
  seedUsernames(seeds: UsernameSeeds): Promise<void>;
}

export function createSettingsManager(deps: {
  readonly settings: SettingsRepository;
  readonly transactor: Transactor;
}): SettingsManager {
  return {
    get: async () => settingsOrDefaults(await deps.settings.get()),
    // Read and save in one transaction, so a concurrent update waits and merges over this one's result.
    update: (update) =>
      deps.transactor.run(async (trx) => {
        const settings = applySettingsUpdate(settingsOrDefaults(await trx.settings.get()), update);
        await trx.settings.save(settings);
        return settings;
      }),
    seedUsernames: (seeds) =>
      deps.transactor.run(async (trx) => {
        const current = settingsOrDefaults(await trx.settings.get());
        if (current.onboarded) return;
        const missing = missingUsernames(current, seeds);
        if (Object.keys(missing).length > 0) await trx.settings.save({ ...current, ...missing });
      }),
  };
}

function missingUsernames(current: Settings, seeds: UsernameSeeds): UsernameSeeds {
  return USERNAME_FIELDS.reduce<UsernameSeeds>((missing, field) => {
    const seed = seeds[field];
    return current[field] === undefined && seed !== undefined ? { ...missing, [field]: seed } : missing;
  }, {});
}
