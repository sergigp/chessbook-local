import type { Epd } from '@chessbook/domain/chess/epd';
import type { ExplorerPosition } from '../../domain/explorer/explorer-position';
import type { RatingBand } from '../../domain/explorer/rating-band';

export interface ExplorerRequest {
  readonly source: 'lichess' | 'masters';
  readonly epd: Epd;
  /** required for source 'lichess' */
  readonly band?: RatingBand | undefined;
}

export interface ExplorerLookupOptions {
  /** never hit the network; undefined when not cached */
  readonly cacheOnly?: boolean | undefined;
}

/**
 * Lichess opening explorer, cache-first (SQLite `explorer_cache`, kept forever), rate limited (1 in flight,
 * ≥300 ms apart, 60 s pause on 429). Returns undefined when data is unavailable (offline, cache-only miss).
 */
export interface ExplorerClient {
  lichess(epd: Epd, band: RatingBand, options?: ExplorerLookupOptions): Promise<ExplorerPosition | undefined>;
  masters(epd: Epd, options?: ExplorerLookupOptions): Promise<ExplorerPosition | undefined>;
  /** Enqueue background fetches (deduplicated, skipped when cached). Returns immediately. */
  prefetch(requests: readonly ExplorerRequest[]): void;
  /** Background fetches still queued or in flight. */
  pendingCount(): number;
}

// TODO(A2): createLichessExplorerClient(db, rateLimiter, token, fetch) implementing ExplorerClient.
