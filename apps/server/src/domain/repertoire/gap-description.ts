import type { Epd } from '@chessbook/domain/chess/epd';
import { playLine } from '@chessbook/domain/chess/position';
import type { Gap } from '@chessbook/domain/repertoire/gap';
import type { GapCandidate } from './gap-candidate';

/** A gap as clients see it: its line in SAN and the deepest known opening along it (from `openingAlong`). */
export function describeGap(gap: GapCandidate, openingAlong: (epds: readonly Epd[]) => string | undefined): Gap {
  const played = playLine(gap.line) ?? [];
  return {
    epd: gap.epd,
    line: [...gap.line],
    sanLine: played.map((move) => move.san),
    incidence: gap.incidence,
    openingName: openingAlong(played.map((move) => move.epdAfter)),
  };
}
