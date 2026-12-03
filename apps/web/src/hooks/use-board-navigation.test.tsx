import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { useBoardNavigation } from './use-board-navigation';

describe('useBoardNavigation', () => {
  it('should step and jump through the line with the keyboard', () => {
    render(<Navigator maxPly={4} initialPly={2} />);
    const seen = [screen.getByTestId('ply').textContent];
    ['ArrowLeft', 'ArrowLeft', 'ArrowLeft', 'End', 'ArrowRight', 'Home', 'ArrowRight'].forEach((key) => {
      fireEvent.keyDown(window, { key });
      seen.push(screen.getByTestId('ply').textContent);
    });
    expect(seen).toEqual(['2', '1', '0', '0', '4', '4', '0', '1']);
  });

  it('should ignore keys typed in an input', () => {
    render(<Navigator maxPly={4} initialPly={2} />);
    const input = screen.getByRole('textbox');
    input.focus();
    fireEvent.keyDown(input, { key: 'ArrowLeft' });
    expect(screen.getByTestId('ply').textContent).toEqual('2');
  });

  it('should ignore keys if disabled', () => {
    render(<Navigator maxPly={4} initialPly={2} enabled={false} />);
    fireEvent.keyDown(window, { key: 'Home' });
    expect(screen.getByTestId('ply').textContent).toEqual('2');
  });
});

function Navigator({ maxPly, initialPly, enabled }: { maxPly: number; initialPly: number; enabled?: boolean }) {
  const [ply, setPly] = useState(initialPly);
  useBoardNavigation({ ply, maxPly, onNavigate: setPly, enabled });
  return (
    <>
      <span data-testid="ply">{ply}</span>
      <input />
    </>
  );
}
