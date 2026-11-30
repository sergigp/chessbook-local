import type { Epd } from '@chessbook/domain/chess/epd';
import type { ExplorerPosition } from '../../domain/explorer/explorer-position';
import type { ExplorerClient, ExplorerRequest } from '../repositories/lichess-explorer-client';

/** In-memory explorer: positions seeded by EPD (band ignored). Records prefetch requests. */
export function fakeExplorerClient(
  seed: {
    lichess?: Record<string, ExplorerPosition>;
    masters?: Record<string, ExplorerPosition>;
  } = {},
): ExplorerClient & {
  prefetched: ExplorerRequest[];
  setLichess(epd: Epd, position: ExplorerPosition): void;
  setMasters(epd: Epd, position: ExplorerPosition): void;
} {
  const lichess = new Map(Object.entries(seed.lichess ?? {}));
  const masters = new Map(Object.entries(seed.masters ?? {}));
  const prefetched: ExplorerRequest[] = [];
  return {
    prefetched,
    lichess: async (epd) => lichess.get(epd),
    masters: async (epd) => masters.get(epd),
    prefetch: (requests) => {
      prefetched.push(...requests);
    },
    pendingCount: () => 0,
    setLichess: (epd, position) => {
      lichess.set(epd, position);
    },
    setMasters: (epd, position) => {
      masters.set(epd, position);
    },
  };
}
