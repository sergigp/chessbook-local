import type { Settings } from '@chessbook/domain/settings/settings';
import type { Username } from '@chessbook/domain/settings/username';
import { applyFieldUpdate, type FieldUpdate } from '../shared/field-update';

type UsernameField = 'lichessUsername' | 'chesscomUsername';

/** A partial change to the settings; a username can also be cleared. */
export type SettingsUpdate = Partial<Omit<Settings, UsernameField>> & {
  readonly [field in UsernameField]?: FieldUpdate<Username>;
};

export function applySettingsUpdate(settings: Settings, update: SettingsUpdate): Settings {
  const { lichessUsername, chesscomUsername, ...rest } = update;
  return {
    ...settings,
    ...rest,
    lichessUsername: applyFieldUpdate(settings.lichessUsername, lichessUsername),
    chesscomUsername: applyFieldUpdate(settings.chesscomUsername, chesscomUsername),
  };
}
