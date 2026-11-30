import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { Epd, START_EPD } from './epd';
import { LineParam, lineToParam, type Line } from './line';
import { epdAfterLine, legalUcis, playLine, playSan, playUci, sideToMove, toEpd } from './position';
import { opposite } from './side';
import { Uci } from './uci';

describe('position properties', () => {
  it('should play every random legal line', () => {
    fc.assert(
      fc.property(randomLine(), (line) => {
        expect(playLine(line)?.map((move) => move.uci)).toEqual(line);
      }),
    );
  });

  it('should chain positions along a line', () => {
    fc.assert(
      fc.property(randomLine(), (line) => {
        const played = playLine(line) ?? [];
        const befores = played.map((move) => move.epdBefore);
        const expected = [START_EPD, ...played.map((move) => move.epdAfter)].slice(0, played.length);
        expect(befores).toEqual(expected);
        expect(epdAfterLine(line)).toEqual(played.at(-1)?.epdAfter ?? START_EPD);
      }),
    );
  });

  it('should produce valid, already normalised epds', () => {
    fc.assert(
      fc.property(randomLine(), (line) => {
        const epd = epdAfterLine(line) as Epd;
        expect(Epd.safeParse(epd).success).toEqual(true);
        expect(toEpd(epd)).toEqual(epd);
        expect(toEpd(`${epd} 12 40`)).toEqual(epd);
      }),
    );
  });

  it('should alternate the side to move', () => {
    fc.assert(
      fc.property(randomLine(), (line) => {
        const played = playLine(line) ?? [];
        played.forEach((move, index) => {
          expect(move.side).toEqual(index % 2 === 0 ? 'white' : 'black');
          expect(sideToMove(move.epdAfter)).toEqual(opposite(move.side));
        });
      }),
    );
  });

  it('should agree between san and uci', () => {
    fc.assert(
      fc.property(randomLine(), (line) => {
        (playLine(line) ?? []).forEach((move) => {
          expect(playSan(move.epdBefore, move.san)).toEqual(move);
          expect(playUci(move.epdBefore, move.uci)).toEqual(move);
        });
      }),
    );
  });

  it('should list only standard uci moves that play', () => {
    fc.assert(
      fc.property(randomLine(), (line) => {
        const epd = epdAfterLine(line) as Epd;
        legalUcis(epd).forEach((uci) => {
          expect(Uci.safeParse(uci).success).toEqual(true);
          expect(playUci(epd, uci)?.uci).toEqual(uci);
        });
      }),
    );
  });

  it('should round trip a line through its query param', () => {
    fc.assert(
      fc.property(randomLine(), (line) => {
        expect(LineParam.parse(lineToParam(line))).toEqual(line);
      }),
    );
  });
});

/** A random legal line of up to 40 plies, each ply picked by index among the legal moves. */
function randomLine(): fc.Arbitrary<Line> {
  return fc.array(fc.nat(), { maxLength: 40 }).map((picks) => {
    const line: Uci[] = [];
    let epd: Epd = START_EPD;
    for (const pick of picks) {
      const moves = legalUcis(epd);
      const uci = moves[pick % Math.max(moves.length, 1)];
      const played = uci && playUci(epd, uci);
      if (!uci || !played) break;
      line.push(uci);
      epd = played.epdAfter;
    }
    return line;
  });
}
