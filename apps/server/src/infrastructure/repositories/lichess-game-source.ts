import { z } from 'zod';
import { GameId } from '../../domain/games/game-id';
import type { ImportedGame } from '../../domain/games/imported-game';
import type { PlayerRatings } from '../../domain/games/player-ratings';
import type { GameSource } from './game-source';

export interface LichessGameSourceOptions {
  /** personal API token (higher rate limits); never logged */
  readonly token?: string | undefined;
  readonly baseUrl?: string | undefined;
  readonly fetch?: typeof fetch | undefined;
}

const LichessPlayer = z.object({
  user: z.object({ name: z.string() }).optional(),
  rating: z.number().int().optional(),
});

const LichessGame = z.object({
  id: z.string(),
  variant: z.string(),
  speed: z.string(),
  status: z.string(),
  createdAt: z.number(),
  lastMoveAt: z.number().optional(),
  initialFen: z.string().optional(),
  winner: z.enum(['white', 'black']).optional(),
  players: z.object({ white: LichessPlayer, black: LichessPlayer }),
  pgn: z.string().optional(),
});
type LichessGame = z.infer<typeof LichessGame>;

const LichessUser = z.object({
  perfs: z.record(z.string(), z.object({ rating: z.number().int().optional() }).optional()).optional(),
});
type LichessUser = z.infer<typeof LichessUser>;

/** Games that were never played to a result: still running, aborted or never started. */
const NOT_PLAYED = new Set(['created', 'started', 'aborted', 'noStart']);

/** How far before the cursor incremental syncs look for games created earlier but finished later. */
const LOOKBACK_MS = 30 * 24 * 60 * 60 * 1000;

/** Lichess games export (ndjson, PGN in JSON) and public user profile. */
export function createLichessGameSource(options: LichessGameSourceOptions = {}): GameSource {
  const baseUrl = options.baseUrl ?? 'https://lichess.org';
  const fetcher = options.fetch ?? fetch;
  const headers = (accept: string): Record<string, string> => ({
    Accept: accept,
    ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
  });
  return {
    name: 'lichess',
    recentGames: async (username, { since, max, isStored }) => {
      const exportGames = async (from?: number): Promise<LichessGame[]> => {
        const query = new URLSearchParams({
          max: String(max),
          pgnInJson: 'true',
          opening: 'false',
          clocks: 'false',
          evals: 'false',
          // incremental syncs take the oldest games first so a backlog over `max` is caught up on the next sync
          ...(from === undefined ? {} : { since: String(from), sort: 'dateAsc' }),
        });
        const response = await fetcher(`${baseUrl}/api/games/user/${encodeURIComponent(username)}?${query}`, {
          headers: headers('application/x-ndjson'),
        });
        if (response.status === 404) throw new Error(`Lichess player ${username} not found`);
        if (!response.ok) throw new Error(`Lichess responded ${response.status}`);
        return parseNdjson(await response.text(), LichessGame);
      };
      if (!since) return (await exportGames()).flatMap((game) => toImportedGame(game) ?? []);

      // Lichess filters `since` by creation time but `since` here is a last-move time: look back so games created
      // before it and finished after it are found, skip stored games, and page on so they never fill the cap.
      const known = isStored ?? (async (_id: string, playedAt: string) => new Date(playedAt) <= since);
      const games: ImportedGame[] = [];
      const seen = new Set<string>();
      let from = since.getTime() - LOOKBACK_MS;
      for (;;) {
        const page = await exportGames(from);
        for (const game of page) {
          const imported = seen.has(game.id) ? undefined : toImportedGame(game);
          seen.add(game.id);
          if (!imported || (await known(imported.id, imported.playedAt))) continue;
          games.push(imported);
          if (games.length >= max) return games;
        }
        const last = page.at(-1);
        if (!last || page.length < max) return games;
        from = Math.max(last.createdAt, from + 1);
      }
    },
    ratings: async (username) => {
      const response = await fetcher(`${baseUrl}/api/user/${encodeURIComponent(username)}`, {
        headers: headers('application/json'),
      });
      if (response.status === 404) return undefined;
      if (!response.ok) throw new Error(`Lichess responded ${response.status}`);
      return toRatings(LichessUser.parse(await response.json()));
    },
  };
}

/** One value per line; a line in a shape this client does not read is skipped, not fatal. */
function parseNdjson<T>(text: string, schema: z.ZodType<T>): T[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '')
    .flatMap((line) => {
      const parsed = schema.safeParse(JSON.parse(line));
      return parsed.success ? [parsed.data] : [];
    });
}

function toImportedGame(game: LichessGame): ImportedGame | undefined {
  const standard = game.variant === 'standard' && !game.initialFen;
  if (!standard || !game.pgn || NOT_PLAYED.has(game.status)) return undefined;
  return {
    id: GameId.parse(`lichess:${game.id}`),
    source: 'lichess',
    url: `https://lichess.org/${game.id}`,
    playedAt: new Date(game.lastMoveAt ?? game.createdAt).toISOString(),
    white: game.players.white.user?.name ?? 'Anonymous',
    black: game.players.black.user?.name ?? 'Anonymous',
    whiteRating: game.players.white.rating,
    blackRating: game.players.black.rating,
    result: game.winner === 'white' ? '1-0' : game.winner === 'black' ? '0-1' : '1/2-1/2',
    timeClass: game.speed,
    pgn: game.pgn,
  };
}

function toRatings(user: LichessUser): PlayerRatings {
  return {
    bullet: user.perfs?.bullet?.rating,
    blitz: user.perfs?.blitz?.rating,
    rapid: user.perfs?.rapid?.rating,
    classical: user.perfs?.classical?.rating,
  };
}
