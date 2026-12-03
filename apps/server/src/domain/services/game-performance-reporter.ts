import { START_EPD } from '@chessbook/domain/chess/epd';
import type { OpeningPerformance } from '@chessbook/domain/games/opening-performance';
import { isMyGame, myOutcome, type Game } from '../games/game';
import { pliesOf } from '../games/game-plies';
import { groupPerformance, type PerformanceEntry, type PerformanceGroup } from '../games/performance-group';
import type { GameRepository } from '../../infrastructure/repositories/sqlite-game-repository';
import { settingsOrDefaults } from '../settings/stored-settings';
import type { SettingsRepository } from '../../infrastructure/repositories/sqlite-settings-repository';
import type { OpeningBook } from '../../infrastructure/repositories/tsv-opening-book';

export const PERFORMANCE_MIN_GAMES = 3;

export interface GamePerformanceReporter {
  /**
   * W/D/L of reviewed games of the configured usernames grouped by the deepest repertoire position they followed that at least
   * `PERFORMANCE_MIN_GAMES` games share, sorted by games desc.
   */
  report(): Promise<OpeningPerformance[]>;
}

export function createGamePerformanceReporter(
  games: GameRepository,
  settings: SettingsRepository,
  openingBook: OpeningBook,
): GamePerformanceReporter {
  return {
    report: async () => {
      const mine = settingsOrDefaults(await settings.get());
      const entries = (await games.list())
        .filter((game) => isMyGame(game, mine))
        .flatMap((game) => toEntry(game) ?? []);
      return groupPerformance(entries, PERFORMANCE_MIN_GAMES).map((group) => toPerformance(group, openingBook));
    },
  };
}

function toEntry(game: Game): PerformanceEntry | undefined {
  if (!game.review) return undefined;
  const plies = pliesOf(game.pgn);
  const followed = plies.slice(0, game.review.ply ?? plies.length);
  return { side: game.mySide, start: START_EPD, followed, outcome: myOutcome(game) };
}

function toPerformance(group: PerformanceGroup, openingBook: OpeningBook): OpeningPerformance {
  return {
    side: group.side,
    line: group.line.map((move) => move.uci),
    sanLine: group.line.map((move) => move.san),
    name: openingBook.nameAlong(group.line.map((move) => move.epdAfter))?.name,
    games: group.games,
    wins: group.wins,
    draws: group.draws,
    losses: group.losses,
    score: (group.wins + group.draws / 2) / group.games,
  };
}
