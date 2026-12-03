import { z } from 'zod';
import { SessionSummary } from '@chessbook/domain/practice/session-summary';
import { PracticeSession, PracticeState } from '../../domain/practice/practice-session';
import type { Database } from '../shared/database';
import type { DatabaseSchema } from '../shared/database-schema';

export interface PracticeSessionRepository {
  findById(id: string): Promise<PracticeSession | undefined>;
  insert(session: PracticeSession): Promise<void>;
  save(session: PracticeSession): Promise<void>;
  deleteAll(): Promise<void>;
}

export function createSqlitePracticeSessionRepository(db: Database): PracticeSessionRepository {
  return {
    findById: async (id) => {
      const row = await db.selectFrom('practice_session').selectAll().where('id', '=', id).executeTakeFirst();
      return row && toSession(row);
    },
    insert: async (session) => {
      await db.insertInto('practice_session').values(toRow(session)).execute();
    },
    save: async (session) => {
      await db.updateTable('practice_session').set(toRow(session)).where('id', '=', session.id).execute();
    },
    deleteAll: async () => {
      await db.deleteFrom('practice_session').execute();
    },
  };
}

/** `state_json` holds the engine state plus the summary once finished. */
const StoredState = z.object({ state: PracticeState, summary: SessionSummary.optional() });

function toSession(row: DatabaseSchema['practice_session']): PracticeSession {
  const stored = StoredState.parse(JSON.parse(row.state_json));
  return PracticeSession.parse({
    id: row.id,
    state: stored.state,
    summary: stored.summary,
    createdAt: row.created_at,
    finishedAt: row.finished_at ?? undefined,
  });
}

function toRow(session: PracticeSession): DatabaseSchema['practice_session'] {
  return {
    id: session.id,
    state_json: JSON.stringify({ state: session.state, summary: session.summary }),
    created_at: session.createdAt,
    finished_at: session.finishedAt ?? null,
  };
}
