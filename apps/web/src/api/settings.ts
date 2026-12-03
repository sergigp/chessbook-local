import { Settings } from '@chessbook/domain/settings/settings';
import type { SettingsPatch } from '@chessbook/domain/settings/settings-patch';
import { client, parsed } from './http';

export function getSettings(): Promise<Settings> {
  return parsed(client.api.settings.$get(), Settings);
}

/** `null` clears an optional username, as the API contract has it. */
export function updateSettings(patch: SettingsPatch): Promise<Settings> {
  return parsed(client.api.settings.$patch({ json: patch }), Settings);
}
