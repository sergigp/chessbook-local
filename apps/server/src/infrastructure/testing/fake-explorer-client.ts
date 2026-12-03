import type { Epd } from '@chessbook/domain/chess/epd';
import type { ExplorerPosition } from '../../domain/explorer/explorer-position';
import type { ExplorerClient, ExplorerRequest } from '../repositories/lichess-explorer-client';

/**
 * In-memory explorer: positions seeded by EPD (band ignored). Records prefetch requests; a prefetched position that is
 * not seeded stays pending. A master game PGN that is not seeded is unknown (null), unless listed as unavailable.
 */
export function fakeExplorerClient(
  seed: {
    lichess?: Record<string, ExplorerPosition>;
    masters?: Record<string, ExplorerPosition>;
    masterGamePgns?: Record<string, string>;
    unavailableMasterGames?: readonly string[];
  } = {},
): ExplorerClient & {
  prefetched: ExplorerRequest[];
  setLichess(epd: Epd, position: ExplorerPosition): void;
  setMasters(epd: Epd, position: ExplorerPosition): void;
} {
  const lichess = new Map(Object.entries(seed.lichess ?? {}));
  const masters = new Map(Object.entries(seed.masters ?? {}));
  const pgns = new Map(Object.entries(seed.masterGamePgns ?? {}));
  const prefetched: ExplorerRequest[] = [];
  const has = (request: ExplorerRequest) => (request.source === 'lichess' ? lichess : masters).has(request.epd);
  const isPending = (request: ExplorerRequest) =>
    !has(request) && prefetched.some((entry) => entry.source === request.source && entry.epd === request.epd);
  return {
    prefetched,
    lichess: async (epd) => lichess.get(epd),
    masters: async (epd) => masters.get(epd),
    masterGamePgn: async (id) => {
      if (seed.unavailableMasterGames?.includes(id)) return undefined;
      const pgn = pgns.get(id);
      return pgn === undefined ? { kind: 'unknown' } : { kind: 'found', pgn };
    },
    prefetch: (requests) => {
      prefetched.push(...requests);
    },
    isPending,
    pendingCount: () => prefetched.filter(isPending).length,
    setLichess: (epd, position) => {
      lichess.set(epd, position);
    },
    setMasters: (epd, position) => {
      masters.set(epd, position);
    },
  };
}
