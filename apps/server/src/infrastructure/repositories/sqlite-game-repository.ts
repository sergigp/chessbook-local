import { Side } from '@chessbook/domain/chess/side';
import { Uci } from '@chessbook/domain/chess/uci';
import { GameSourceName } from '@chessbook/domain/games/game-source';
import { RepertoireId } from '@chessbook/domain/repertoire/repertoire-id';
import type { DeviationKind, Game, GameResult, GameReview } from '../../domain/games/game';
import type { Database } from '../shared/database';
import type { DatabaseSchema } from '../shared/database-schema';

export interface GameRepository {
  /** Every stored game, newest first. */
  list(): Promise<Game[]>;
  findById(id: string): Promise<Game | undefined>;
  /** Most recently played game of a source played by `username` (case-insensitive). */
  findLatest(source: GameSourceName, username: string): Promise<Game | undefined>;
  insert(games: readonly Game[]): Promise<void>;
  save(game: Game): Promise<void>;
}

export function createSqliteGameRepository(db: Database): GameRepository {
  const base = () => db.selectFrom('game').selectAll().orderBy('played_at', 'desc').orderBy('id', 'desc');
  return {
    list: async () => (await base().execute()).map(toGame),
    findById: async (id) => {
      const row = await base().where('id', '=', id).executeTakeFirst();
      return row && toGame(row);
    },
    findLatest: async (source, username) => {
      const player = username.toLowerCase();
      const row = await base()
        .where('source', '=', source)
        .where((eb) => eb.or([eb(eb.fn('lower', ['white']), '=', player), eb(eb.fn('lower', ['black']), '=', player)]))
        .executeTakeFirst();
      return row && toGame(row);
    },
    insert: async (games) => {
      for (const game of games) await db.insertInto('game').values(toRow(game)).execute();
    },
    save: async (game) => {
      await db.updateTable('game').set(toRow(game)).where('id', '=', game.id).execute();
    },
  };
}

function toGame(row: DatabaseSchema['game']): Game {
  return {
    id: row.id,
    source: GameSourceName.parse(row.source),
    url: row.url,
    playedAt: row.played_at,
    mySide: Side.parse(row.my_side),
    white: row.white,
    black: row.black,
    whiteRating: row.white_rating ?? undefined,
    blackRating: row.black_rating ?? undefined,
    result: row.result as GameResult,
    timeClass: row.time_class,
    pgn: row.pgn,
    review: toReview(row),
  };
}

function toReview(row: DatabaseSchema['game']): GameReview | undefined {
  if (row.repertoire_id === null || row.deviation_kind === null) return undefined;
  return {
    repertoireId: RepertoireId.parse(row.repertoire_id),
    kind: row.deviation_kind as DeviationKind,
    ply: row.deviation_ply ?? undefined,
    expectedUci: row.expected_uci === null ? undefined : Uci.parse(row.expected_uci),
  };
}

function toRow(game: Game): DatabaseSchema['game'] {
  return {
    id: game.id,
    source: game.source,
    url: game.url,
    played_at: game.playedAt,
    my_side: game.mySide,
    white: game.white,
    black: game.black,
    white_rating: game.whiteRating ?? null,
    black_rating: game.blackRating ?? null,
    result: game.result,
    time_class: game.timeClass,
    pgn: game.pgn,
    repertoire_id: game.review?.repertoireId ?? null,
    deviation_ply: game.review?.ply ?? null,
    deviation_kind: game.review?.kind ?? null,
    expected_uci: game.review?.expectedUci ?? null,
  };
}
