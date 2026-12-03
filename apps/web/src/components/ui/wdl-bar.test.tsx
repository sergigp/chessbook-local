import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { WdlBar } from './wdl-bar';
import { wdlPercentages } from '../../lib/wdl-percentages';

describe('wdlPercentages', () => {
  it('should round to whole percentages summing to 100', () => {
    expect([
      wdlPercentages({ white: 1, draws: 1, black: 1 }),
      wdlPercentages({ white: 520, draws: 180, black: 300 }),
      wdlPercentages({ white: 0, draws: 0, black: 0 }),
    ]).toEqual([
      { white: 34, draws: 33, black: 33 },
      { white: 52, draws: 18, black: 30 },
      { white: 0, draws: 0, black: 0 },
    ]);
  });
});

describe('WdlBar', () => {
  it('should label each segment with its percentage', () => {
    render(<WdlBar results={{ white: 520, draws: 180, black: 300 }} />);
    const bar = screen.getByRole('img');
    expect({
      label: bar.getAttribute('aria-label'),
      segments: [...bar.children].map((segment) => segment.textContent),
    }).toEqual({ label: 'White wins 52%, draws 18%, Black wins 30%', segments: ['52%', '18%', '30%'] });
  });

  it('should leave narrow segments unlabeled', () => {
    render(<WdlBar results={{ white: 60, draws: 5, black: 35 }} />);
    expect([...screen.getByRole('img').children].map((segment) => segment.textContent)).toEqual(['60%', '', '35%']);
  });

  it('should say there are no games', () => {
    render(<WdlBar results={{ white: 0, draws: 0, black: 0 }} />);
    expect(screen.getByRole('img').getAttribute('aria-label')).toEqual('No games');
  });
});
