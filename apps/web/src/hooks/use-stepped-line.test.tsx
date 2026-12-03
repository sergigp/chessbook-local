import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { STEP_MS, useSteppedLine, type SteppedLine } from './use-stepped-line';

// the timing of each step is not visible in a component test: the screens only show where the line ends up
describe('useSteppedLine', () => {
  beforeEach(() => vi.useFakeTimers());

  it('should reveal an extended line one move at a time', () => {
    const { result, rerender } = renderHook(({ target }) => useSteppedLine(target), {
      initialProps: { target: ['e4'] },
    });
    rerender({ target: ['e4', 'e5', 'Nf3', 'Nc6'] });
    const seen = [result.current];
    act(() => vi.advanceTimersByTime(0));
    seen.push(result.current);
    act(() => vi.advanceTimersByTime(STEP_MS));
    seen.push(result.current);
    act(() => vi.advanceTimersByTime(STEP_MS));
    seen.push(result.current);

    expect(seen).toEqual([
      stepped(['e4'], true),
      stepped(['e4', 'e5'], true),
      stepped(['e4', 'e5', 'Nf3'], true),
      stepped(['e4', 'e5', 'Nf3', 'Nc6'], false),
    ]);
  });

  it('should show a different line at once', () => {
    const { result, rerender } = renderHook(({ target }) => useSteppedLine(target), {
      initialProps: { target: ['e4', 'e5', 'Nf3'] },
    });

    rerender({ target: ['d4'] });

    expect(result.current).toEqual(stepped(['d4'], false));
  });
});

function stepped(line: string[], animating: boolean): SteppedLine<string> {
  return { line, animating };
}
