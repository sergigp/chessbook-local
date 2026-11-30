import { serve } from '@hono/node-server';
import { resolve } from 'node:path';
import { createApp } from './application/http/app';
import { createPgnExporter } from './domain/services/pgn-exporter';
import { createPgnImporter } from './domain/services/pgn-importer';
import { createSettingsManager } from './domain/services/settings-manager';
import { createLichessStudyClient } from './infrastructure/client/lichess-study-client';
import { createSqliteNoteRepository } from './infrastructure/repositories/sqlite-note-repository';
import { createSqliteRepertoireMoveRepository } from './infrastructure/repositories/sqlite-repertoire-move-repository';
import { createSqliteRepertoireRepository } from './infrastructure/repositories/sqlite-repertoire-repository';
import { createSqliteSettingsRepository } from './infrastructure/repositories/sqlite-settings-repository';
import { systemClock } from './infrastructure/shared/clock';
import { openDatabase } from './infrastructure/shared/database';
import { randomIds } from './infrastructure/shared/id-generator';

const port = Number(process.env.PORT ?? 4317);
const databasePath = process.env.DATABASE_PATH ?? resolve(import.meta.dirname, '../../../data/chessbook.sqlite');

const db = await openDatabase(databasePath);

// --- repositories -----------------------------------------------------------------------------------------------
const settingsRepository = createSqliteSettingsRepository(db);
const repertoireRepository = createSqliteRepertoireRepository(db);
const repertoireMoveRepository = createSqliteRepertoireMoveRepository(db);
const noteRepository = createSqliteNoteRepository(db);

// --- infrastructure clients (A2, A6) ----------------------------------------------------------------------------
const studyClient = createLichessStudyClient({ token: process.env.LICHESS_TOKEN });

// --- domain services --------------------------------------------------------------------------------------------
const settings = createSettingsManager(settingsRepository);
const pgnRepositories = { repertoires: repertoireRepository, moves: repertoireMoveRepository, notes: noteRepository };
const pgnImporter = createPgnImporter({ ...pgnRepositories, studies: studyClient, clock: systemClock, ids: randomIds });
const pgnExporter = createPgnExporter(pgnRepositories);
await seedUsernames();

// --- http -------------------------------------------------------------------------------------------------------
const app = createApp({
  settings,
  repertoires: {},
  positions: {},
  practice: {},
  imports: { importer: pgnImporter, exporter: pgnExporter },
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
