import { describe, expect, it } from 'vitest';
import { builderArrows } from './builder-arrows';

describe('builderArrows', () => {
  it('should draw plans, saved moves, the upcoming reply and the hovered move', () => {
    expect(
      builderArrows({
        plans: [{ from: 'f1', to: 'c4' }],
        saved: ['e2e4', 'd2d4'],
        hovered: 'g1f3',
        upcoming: 'e7e5',
      }),
    ).toEqual([
      { from: 'f1', to: 'c4', brush: 'blue' },
      { from: 'e2', to: 'e4', brush: 'green' },
      { from: 'd2', to: 'd4', brush: 'green' },
      { from: 'e7', to: 'e5', brush: 'amber' },
      { from: 'g1', to: 'f3', brush: 'amber' },
    ]);
  });

  it('should draw a hovered saved move once, in amber', () => {
    expect(builderArrows({ plans: [], saved: ['e2e4', 'd2d4'], hovered: 'e2e4', upcoming: undefined })).toEqual([
      { from: 'd2', to: 'd4', brush: 'green' },
      { from: 'e2', to: 'e4', brush: 'amber' },
    ]);
  });

  it('should cap the plan arrows', () => {
    const plans = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((file) => ({ from: `${file}2`, to: `${file}4` }));

    expect(builderArrows({ plans, saved: [], hovered: undefined, upcoming: undefined })).toEqual(
      ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((file) => ({ from: `${file}2`, to: `${file}4`, brush: 'blue' })),
    );
  });

  it('should draw nothing without moves to show', () => {
    expect(builderArrows({ plans: [], saved: [], hovered: undefined, upcoming: undefined })).toEqual([]);
  });
});
