import type { ModelGame } from '@chessbook/domain/explorer/model-game';
import type { ExplorerTopGame } from './explorer-position';

/** Masters games are viewable on Lichess through the explorer's import route. */
export function modelGameUrl(id: string): string {
  return `https://lichess.org/import/master/${id}/white`;
}

export function modelGameFromTopGame(game: ExplorerTopGame): ModelGame {
  return {
    id: game.id,
    white: game.white,
    black: game.black,
    whiteRating: game.whiteRating,
    blackRating: game.blackRating,
    year: game.year,
    result: game.winner === 'white' ? '1-0' : game.winner === 'black' ? '0-1' : '1/2-1/2',
    url: modelGameUrl(game.id),
  };
}

/** Game metadata read from the PGN tag pairs, with the PGN itself. */
export function modelGameFromPgn(id: string, pgn: string): ModelGame {
  const tags = new Map([...pgn.matchAll(/^\[(\w+) "([^"]*)"\]$/gm)].map((match) => [match[1], match[2]]));
  const result = tags.get('Result');
  return {
    id,
    white: tags.get('White') ?? '?',
    black: tags.get('Black') ?? '?',
    whiteRating: optionalInt(tags.get('WhiteElo')),
    blackRating: optionalInt(tags.get('BlackElo')),
    year: optionalInt(tags.get('Date')?.slice(0, 4)),
    result: result === '1-0' || result === '0-1' ? result : '1/2-1/2',
    url: modelGameUrl(id),
    pgn,
  };
}

function optionalInt(value: string | undefined): number | undefined {
  const parsed = Number(value);
  return value && Number.isInteger(parsed) ? parsed : undefined;
}
