import fc from 'fast-check';
import { START_EPD, type Epd } from '@chessbook/domain/chess/epd';
import type { Line } from '@chessbook/domain/chess/line';
import { legalUcis, playLine, playUci } from '@chessbook/domain/chess/position';
import type { Side } from '@chessbook/domain/chess/side';
import type { Uci } from '@chessbook/domain/chess/uci';
import type { MoveSource } from '@chessbook/domain/repertoire/move-source';
import type { RepertoireId } from '@chessbook/domain/repertoire/repertoire-id';
import type { RepertoireMove } from '@chessbook/domain/repertoire/repertoire-move';
import { RepertoireMoveId } from '@chessbook/domain/repertoire/repertoire-move-id';

export const RANDOM_REPERTOIRE_ID = 'rep-1' as RepertoireId;
const CREATED_AT = '2026-11-30T10:00:00.000Z';

/** Runs per property: enough to explore, few enough to keep a property file under a couple of seconds. */
export const PROPERTY_RUNS = { numRuns: 50 };

/**
 * A random legal line from the start; `picks` index into the legal moves, so shrinking keeps it legal. Picking among
 * the first few legal moves makes lines share prefixes and transpose often.
 */
export function randomLine(maxPlies = 10): fc.Arbitrary<Line> {
  return fc.array(fc.nat({ max: 5 }), { maxLength: maxPlies }).map((picks) => {
    const line: Uci[] = [];
    let epd: Epd = START_EPD;
    for (const pick of picks) {
      const moves = legalUcis(epd);
      const uci = moves[pick % Math.max(moves.length, 1)];
      const played = uci === undefined ? undefined : playUci(epd, uci);
      if (!played) break;
      line.push(played.uci);
      epd = played.epdAfter;
    }
    return line;
  });
}

/** Several random lines: together they branch, share moves and transpose. */
export function randomLines(maxLines = 6, maxPlies = 10): fc.Arbitrary<Line[]> {
  return fc.array(randomLine(maxPlies), { minLength: 1, maxLength: maxLines });
}

/** The stored moves of `lines`, each (position, move) once in first-played order, like adding the lines one by one. */
export function repertoireMovesOf(
  side: Side,
  lines: readonly Line[],
  options: { repertoireId?: RepertoireId; source?: (index: number) => MoveSource } = {},
): RepertoireMove[] {
  const played = lines.flatMap((line) => playLine(line) ?? []);
  const unique = played.filter(
    (move, index) =>
      played.findIndex((other) => other.epdBefore === move.epdBefore && other.uci === move.uci) === index,
  );
  return unique.map((move, index) => ({
    id: RepertoireMoveId.parse(`move-${index + 1}`),
    repertoireId: options.repertoireId ?? RANDOM_REPERTOIRE_ID,
    epd: move.epdBefore,
    uci: move.uci,
    san: move.san,
    epdAfter: move.epdAfter,
    mine: move.side === side,
    source: options.source?.(index) ?? 'manual',
    disabled: false,
    createdAt: CREATED_AT,
  }));
}

export function randomSide(): fc.Arbitrary<Side> {
  return fc.constantFrom<Side>('white', 'black');
}
