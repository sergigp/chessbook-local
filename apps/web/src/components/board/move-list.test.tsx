import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { MoveList } from './move-list';

describe('MoveList', () => {
  it('should number the moves and show the opening name and a placeholder for the next move', () => {
    render(
      <MoveList
        sans={['e4', 'e5', 'Nf3']}
        currentPly={3}
        onSelectPly={() => undefined}
        placeholder
        openingName="King's Knight Opening"
      />,
    );
    expect({
      opening: screen.getByText("King's Knight Opening").textContent,
      moves: screen.getByRole('list', { name: 'Moves' }).textContent,
      current: screen.getByRole('button', { current: 'step' }).textContent,
    }).toEqual({ opening: "King's Knight Opening", moves: '1.e4e52.Nf3＿', current: 'Nf3' });
  });

  it('should jump to the clicked ply', async () => {
    const user = userEvent.setup();
    const selected: number[] = [];
    render(<MoveList sans={['e4', 'e5', 'Nf3', 'Nc6']} currentPly={4} onSelectPly={(ply) => selected.push(ply)} />);
    await user.click(screen.getByRole('button', { name: 'e5' }));
    await user.click(screen.getByRole('button', { name: 'e4' }));
    expect(selected).toEqual([2, 1]);
  });

  it('should not let the user pick a move when read-only', () => {
    render(<MoveList sans={['d4']} currentPly={1} />);
    expect(screen.queryAllByRole('button')).toEqual([]);
  });

  it('should show the starting position for an empty line', () => {
    render(<MoveList sans={[]} currentPly={0} />);
    expect(screen.getByText('Starting position').tagName).toEqual('P');
  });
});
