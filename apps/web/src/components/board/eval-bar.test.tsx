import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { EvalBar } from './eval-bar';

function meter() {
  const bar = screen.getByRole('meter', { name: 'Engine evaluation' });
  return {
    value: bar.getAttribute('aria-valuenow'),
    text: bar.getAttribute('aria-valuetext'),
    title: bar.getAttribute('title'),
    label: bar.textContent,
  };
}

describe('EvalBar', () => {
  it('should show an even bar while there is no evaluation', () => {
    render(<EvalBar orientation="white" />);

    expect(meter()).toEqual({ value: '50', text: 'No evaluation', title: 'Evaluating…', label: '' });
  });

  it('should show a centipawn score with its depth', () => {
    render(<EvalBar cp={150} depth={22} orientation="white" />);

    expect(meter()).toEqual({ value: '63', text: '+1.50', title: '+1.50 · depth 22', label: '1.50' });
  });

  it('should give the whole bar to the side that mates', () => {
    render(<EvalBar mate={-3} orientation="black" thinking />);

    expect(meter()).toEqual({ value: '0', text: '-M3', title: '-M3', label: 'M3' });
  });
});
