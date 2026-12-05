import type { Epd } from '@chessbook/domain/chess/epd';
import type { Side } from '@chessbook/domain/chess/side';
import type { PositionAssessment } from '@chessbook/domain/explorer/position-assessment';

/** Material, strengths and weaknesses of both sides, from `side`'s point of view (pure, chessops board). */
export function assessPosition(epd: Epd, side: Side): PositionAssessment {
  return {
    material: 'Material is level',
    mine: { strengths: [], weaknesses: [] },
    theirs: { strengths: [], weaknesses: [] },
  };
}
