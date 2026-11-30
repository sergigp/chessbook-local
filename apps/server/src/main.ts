import { serve } from '@hono/node-server';
import { resolve } from 'node:path';
import { createApp } from './application/http/app';
import { createSettingsManager } from './domain/services/settings-manager';
import { createSqliteSettingsRepository } from './infrastructure/repositories/sqlite-settings-repository';
import { openDatabase } from './infrastructure/shared/database';

const port = Number(process.env.PORT ?? 4317);
const databasePath = process.env.DATABASE_PATH ?? resolve(import.meta.dirname, '../../../data/chessbook.sqlite');

const db = await openDatabase(databasePath);

// --- repositories -----------------------------------------------------------------------------------------------
const settingsRepository = createSqliteSettingsRepository(db);

// --- infrastructure clients (A2, A6) ----------------------------------------------------------------------------

// --- domain services --------------------------------------------------------------------------------------------
const settings = createSettingsManager(settingsRepository);
await seedUsernames();

// --- http -------------------------------------------------------------------------------------------------------
const app = createApp({
  settings,
  repertoires: {},
  positions: {},
  practice: {},
  imports: {},
  games: {},
});

serve({ fetch: app.fetch, port, hostname: '127.0.0.1' }, () => {
  console.log(`chessbook server on http://127.0.0.1:${port}`);
});

async function seedUsernames(): Promise<void> {
  const current = await settings.get();
  const chesscomUsername = current.chesscomUsername ?? process.env.CHESSCOM_USERNAME;
  const lichessUsername = current.lichessUsername ?? process.env.LICHESS_USERNAME;
  if (chesscomUsername !== current.chesscomUsername || lichessUsername !== current.lichessUsername) {
    await settings.update({ chesscomUsername, lichessUsername });
  }
}
