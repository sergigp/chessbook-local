import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PracticeSummary } from './practice-summary';

describe('PracticeSummary', () => {
  it('should describe the correct count as moves right on the first try', () => {
    render(
      <PracticeSummary
        summary={{ practiced: 4, correct: 1, accuracy: 0.25, mastery: 0.5 }}
        now={new Date('2026-12-02T10:00:00Z')}
        onContinue={() => {}}
      />,
    );

    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'You practiced 4 moves.',
      'You got 1 move right on the first try (25%).',
    ]);
  });
});
