import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { SettingsPatch } from '@chessbook/domain/settings/settings';
import type { SettingsManager } from '../../domain/services/settings-manager';

export function settingsRouter(settings: SettingsManager) {
  return new Hono()
    .get('/', async (c) => c.json(await settings.get(), 200))
    .patch('/', zValidator('json', SettingsPatch), async (c) => {
      const result = await settings.update(c.req.valid('json'));
      return c.json(result.unwrap(), 200);
    });
}
