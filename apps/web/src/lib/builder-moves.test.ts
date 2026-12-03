import { describe, expect, it } from 'vitest';
import { builderMoves } from './builder-moves';

describe('builderMoves', () => {
  it('should split my saved moves from the candidates left on my turn', () => {
    const report = {
      savedMoves: [saved('e2e4'), saved('d2d4', { disabled: true }), saved('c2c4', { mine: false })],
      candidates: [{ uci: 'e2e4' }, { uci: 'd2d4' }, { uci: 'c2c4' }, { uci: 'g1f3' }],
    };

    expect(builderMoves(report, true)).toEqual({
      savedMine: [saved('e2e4'), saved('d2d4', { disabled: true })],
      enabledSaved: [saved('e2e4')],
      savedUcis: new Set(['e2e4', 'd2d4']),
      candidates: [{ uci: 'c2c4' }, { uci: 'g1f3' }],
    });
  });

  it('should ignore saved moves on the opponent turn', () => {
    const report = { savedMoves: [saved('e7e5')], candidates: [{ uci: 'e7e5' }, { uci: 'c7c5' }] };

    expect(builderMoves(report, false)).toEqual({
      savedMine: [],
      enabledSaved: [],
      savedUcis: new Set(),
      candidates: [{ uci: 'e7e5' }, { uci: 'c7c5' }],
    });
  });

  it('should offer nothing without a report', () => {
    expect([builderMoves(undefined, true), builderMoves(undefined, false)]).toEqual([
      { savedMine: [], enabledSaved: [], savedUcis: new Set(), candidates: [] },
      { savedMine: [], enabledSaved: [], savedUcis: new Set(), candidates: [] },
    ]);
  });
});

function saved(uci: string, overrides: { mine?: boolean; disabled?: boolean } = {}) {
  return { uci, mine: true, disabled: false, ...overrides };
}
