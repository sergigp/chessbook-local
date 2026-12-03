import type { z } from 'zod';
import { validator } from './validator';
import { Hono } from 'hono';
import { SettingsPatch } from '@chessbook/domain/settings/settings-patch';
import type { Username } from '@chessbook/domain/settings/username';
import type { SettingsManager } from '../../domain/services/settings-manager';
import type { SettingsUpdate } from '../../domain/settings/settings-update';
import type { FieldUpdate } from '../../domain/shared/field-update';

export function settingsRouter(settings: SettingsManager) {
  return new Hono()
    .get('/', async (c) => c.json(await settings.get(), 200))
    .patch('/', validator('json', SettingsPatch), async (c) =>
      c.json(await settings.update(toSettingsUpdate(c.req.valid('json'))), 200),
    );
}

function toSettingsUpdate(patch: z.infer<typeof SettingsPatch>): SettingsUpdate {
  const { lichessUsername, chesscomUsername, ...rest } = patch;
  return {
    ...rest,
    lichessUsername: toUsernameUpdate(lichessUsername),
    chesscomUsername: toUsernameUpdate(chesscomUsername),
  };
}

/** `null` clears the username; an absent one keeps it. */
function toUsernameUpdate(username: Username | null | undefined): FieldUpdate<Username> | undefined {
  if (username === undefined) return undefined;
  return username === null ? { kind: 'clear' } : { kind: 'set', value: username };
}
