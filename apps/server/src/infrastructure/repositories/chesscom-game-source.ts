import { INITIAL_FEN } from 'chessops/fen';
import { z } from 'zod';
import { GameId } from '../../domain/games/game-id';
import type { ImportedGame } from '../../domain/games/imported-game';
import type { PlayerRatings } from '../../domain/games/player-ratings';
import type { GameSource } from './game-source';

export interface ChesscomGameSourceOptions {
  readonly baseUrl?: string | undefined;
  readonly fetch?: typeof fetch | undefined;
}

const ChesscomPlayer = z.object({
  username: z.string(),
  rating: z.number().int().optional(),
  result: z.string(),
});

const ChesscomGame = z.object({
  url: z.string(),
  pgn: z.string().optional(),
  end_time: z.number(),
  time_class: z.string(),
  rules: z.string(),
  initial_setup: z.string().optional(),
  white: ChesscomPlayer,
  black: ChesscomPlayer,
});
type ChesscomGame = z.infer<typeof ChesscomGame>;

const ChesscomArchives = z.object({ archives: z.array(z.string()) });

/** A month of games; a game in a shape this client does not read (e.g. an odd variant) is skipped, not fatal. */
const ChesscomMonth = z.object({
  games: z.array(z.unknown()).transform((games) =>
    games.flatMap((game) => {
      const parsed = ChesscomGame.safeParse(game);
      return parsed.success ? [parsed.data] : [];
    }),
  ),
});

const ChesscomRecord = z.object({ last: z.object({ rating: z.number().int().optional() }).optional() }).optional();

const ChesscomStats = z.object({
  chess_bullet: ChesscomRecord,
  chess_blitz: ChesscomRecord,
  chess_rapid: ChesscomRecord,
  chess_daily: ChesscomRecord,
});
type ChesscomStats = z.infer<typeof ChesscomStats>;

const USER_AGENT = 'chessbook-local (personal use)';
const FIRST_SYNC_ARCHIVES = 3;
const DRAW_RESULTS = new Set(['agreed', 'repetition', 'stalemate', 'insufficient', '50move', 'timevsinsufficient']);

/** Chess.com public API: monthly archives, standard chess from the initial position only. */
export function createChesscomGameSource(options: ChesscomGameSourceOptions = {}): GameSource {
  const baseUrl = options.baseUrl ?? 'https://api.chess.com';
  const fetchJson = jsonFetcher(options.fetch ?? fetch);
  return {
    name: 'chesscom',
    recentGames: async (username, { since, max }) => {
      const player = `${baseUrl}/pub/player/${encodeURIComponent(username.toLowerCase())}`;
      const archives = await fetchJson(`${player}/games/archives`, ChesscomArchives);
      if (!archives) throw new Error(`Chess.com player ${username} not found`);
      // first sync: newest games; incremental: oldest games after `since`, so a backlog over `max` is caught up later
      const toFetch = archivesToFetch(archives.archives, since);
      const games: ImportedGame[] = [];
      for (const archive of since ? toFetch : toFetch.toReversed()) {
        const month = await fetchJson(archive, ChesscomMonth);
        const imported = (month?.games ?? []).flatMap((game) => toImportedGame(game) ?? []);
        games.push(...imported.filter((game) => !since || new Date(game.playedAt) > since));
        if (games.length >= max) break;
      }
      return games
        .toSorted((a, b) => (since ? a.playedAt.localeCompare(b.playedAt) : b.playedAt.localeCompare(a.playedAt)))
        .slice(0, max);
    },
    ratings: async (username) => {
      const stats = await fetchJson(
        `${baseUrl}/pub/player/${encodeURIComponent(username.toLowerCase())}/stats`,
        ChesscomStats,
      );
      return stats && toRatings(stats);
    },
  };
}

/** Parsed with `schema`; undefined on 404, throws on other failures and on an unexpected body. */
function jsonFetcher(fetcher: typeof fetch) {
  return async <T>(url: string, schema: z.ZodType<T>): Promise<T | undefined> => {
    const response = await fetcher(url, { headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' } });
    if (response.status === 404) return undefined;
    if (!response.ok) throw new Error(`Chess.com responded ${response.status} for ${new URL(url).pathname}`);
    return schema.parse(await response.json());
  };
}

/** Archives (oldest first) of the months since `since`, or the last few on a first sync. */
function archivesToFetch(archives: readonly string[], since: Date | undefined): string[] {
  if (!since) return archives.slice(-FIRST_SYNC_ARCHIVES);
  const sinceMonth = since.getUTCFullYear() * 12 + since.getUTCMonth();
  return archives.filter((archive) => {
    const match = /\/(\d{4})\/(\d{2})$/.exec(archive);
    return !match || Number(match[1]) * 12 + Number(match[2]) - 1 >= sinceMonth;
  });
}

function toImportedGame(game: ChesscomGame): ImportedGame | undefined {
  const standard = !game.initial_setup || game.initial_setup === INITIAL_FEN;
  if (game.rules !== 'chess' || !standard || !game.pgn) return undefined;
  return {
    id: GameId.parse(`chesscom:${game.url.split('/').at(-1)}`),
    source: 'chesscom',
    url: game.url,
    playedAt: new Date(game.end_time * 1000).toISOString(),
    white: game.white.username,
    black: game.black.username,
    whiteRating: game.white.rating,
    blackRating: game.black.rating,
    result: resultOf(game),
    timeClass: game.time_class,
    pgn: game.pgn,
  };
}

function resultOf(game: ChesscomGame): ImportedGame['result'] {
  if (game.white.result === 'win') return '1-0';
  if (game.black.result === 'win') return '0-1';
  return DRAW_RESULTS.has(game.white.result) ? '1/2-1/2' : '*';
}

function toRatings(stats: ChesscomStats): PlayerRatings {
  return {
    bullet: stats.chess_bullet?.last?.rating,
    blitz: stats.chess_blitz?.last?.rating,
    rapid: stats.chess_rapid?.last?.rating,
    classical: stats.chess_daily?.last?.rating,
  };
}
