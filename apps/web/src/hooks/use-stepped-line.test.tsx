import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STEP_MS, useSteppedLine } from './use-stepped-line';

describe('useSteppedLine', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('should reveal an extended line one move at a time', () => {
    const { rerender } = render(<Line target={['e4']} />);
    rerender(<Line target={['e4', 'e5', 'Nf3', 'Nc6']} />);
    const seen = [shown()];
    act(() => vi.advanceTimersByTime(0));
    seen.push(shown());
    act(() => vi.advanceTimersByTime(STEP_MS));
    seen.push(shown());
    act(() => vi.advanceTimersByTime(STEP_MS));
    seen.push(shown());
    expect(seen).toEqual(['e4|animating', 'e4 e5|animating', 'e4 e5 Nf3|animating', 'e4 e5 Nf3 Nc6|idle']);
  });

  it('should show a different line at once', () => {
    const { rerender } = render(<Line target={['e4', 'e5', 'Nf3']} />);
    rerender(<Line target={['d4']} />);
    expect(shown()).toEqual('d4|idle');
  });
});

function Line({ target }: { target: string[] }) {
  const { line, animating } = useSteppedLine(target);
  return <span data-testid="line">{`${line.join(' ')}|${animating ? 'animating' : 'idle'}`}</span>;
}

function shown(): string | null {
  return screen.getByTestId('line').textContent;
}
