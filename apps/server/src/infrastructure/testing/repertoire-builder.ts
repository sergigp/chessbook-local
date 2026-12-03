import type { z } from 'zod';
import { START_EPD } from '@chessbook/domain/chess/epd';
import { epdAfterLine } from '@chessbook/domain/chess/position';
import { Uci } from '@chessbook/domain/chess/uci';
import { Repertoire } from '@chessbook/domain/repertoire/repertoire';
import { RepertoireMove } from '@chessbook/domain/repertoire/repertoire-move';

const CREATED_AT = '2026-11-01T00:00:00.000Z';

/** A valid white repertoire `rep-1`; override any field (plain strings are parsed into their brands). */
export function aRepertoire(overrides: Partial<z.input<typeof Repertoire>> = {}): Repertoire {
  return Repertoire.parse({ id: 'rep-1', name: 'My repertoire', side: 'white', createdAt: CREATED_AT, ...overrides });
}

/** A valid own manual move 1.e4 of `rep-1`; override any field (plain strings are parsed into their brands). */
export function aRepertoireMove(overrides: Partial<z.input<typeof RepertoireMove>> = {}): RepertoireMove {
  return RepertoireMove.parse({
    id: 'move-1',
    repertoireId: 'rep-1',
    epd: START_EPD,
    uci: 'e2e4',
    san: 'e4',
    epdAfter: epdAfterLine([Uci.parse('e2e4')]),
    mine: true,
    source: 'manual',
    disabled: false,
    createdAt: CREATED_AT,
    ...overrides,
  });
}
