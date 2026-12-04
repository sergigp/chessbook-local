import { describe, expect, it } from 'vitest';
import { START_EPD } from '@chessbook/domain/chess/epd';
import { epdAfterLine } from '@chessbook/domain/chess/position';
import { San } from '@chessbook/domain/chess/san';
import { Uci } from '@chessbook/domain/chess/uci';
import type { TreeNode } from '@chessbook/domain/repertoire/tree-node';
import { branchTrim, trimConfirmCopy } from './branch-trim';

describe('branchTrim', () => {
  it('should describe the move at a line', () => {
    const tree = [
      move('e2e4', 'e4', [move('e7e5', 'e5', [move('g1f3', 'Nf3')]), move('c7c5', 'c5', [move('b1c3', 'Nc3')])]),
    ];

    expect(branchTrim(tree, line('e2e4', 'c7c5'))).toEqual({
      move: { epd: epdAfterLine(line('e2e4')), uci: 'c7c5' },
      parent: ['e2e4'],
      label: '1…c5',
      san: 'c5',
      following: 1,
    });
  });

  it('should count every move below it', () => {
    const tree = [
      move('e2e4', 'e4', [
        move('e7e5', 'e5', [move('g1f3', 'Nf3', [move('b8c6', 'Nc6', [move('f1c4', 'Bc4')]), move('d7d6', 'd6')])]),
      ]),
    ];

    expect([
      branchTrim(tree, line('e2e4'))?.following,
      branchTrim(tree, line('e2e4', 'e7e5', 'g1f3'))?.following,
      branchTrim(tree, line('e2e4', 'e7e5', 'g1f3', 'd7d6'))?.following,
    ]).toEqual([5, 3, 0]);
  });

  it('should skip a line that is not in the tree', () => {
    const tree = [move('e2e4', 'e4', [move('e7e5', 'e5')])];

    expect([
      branchTrim(tree, []),
      branchTrim(tree, line('d2d4')),
      branchTrim(tree, line('e2e4', 'c7c5')),
      branchTrim(tree, line('e2e4', 'e7e5', 'g1f3')),
    ]).toEqual([undefined, undefined, undefined, undefined]);
  });
});

describe('trimConfirmCopy', () => {
  it('should word the confirmation by what follows', () => {
    const trim = {
      move: { epd: START_EPD, uci: Uci.parse('c7c5') },
      parent: line('e2e4'),
      label: '1…c5',
      san: 'c5',
      following: 1,
    };

    expect([
      trimConfirmCopy(trim),
      trimConfirmCopy({ ...trim, following: 3 }),
      trimConfirmCopy({ ...trim, following: 0 }),
    ]).toEqual([
      {
        title: 'Trim 1…c5?',
        description: 'Removes 1…c5 and up to 1 move after it, with their practice history. This cannot be undone.',
      },
      {
        title: 'Trim 1…c5?',
        description: 'Removes 1…c5 and up to 3 moves after it, with their practice history. This cannot be undone.',
      },
      { title: 'Trim 1…c5?', description: 'Removes 1…c5 and its practice history.' },
    ]);
  });
});

function line(...moves: string[]): Uci[] {
  return moves.map((uci) => Uci.parse(uci));
}

/** A saved tree move with plain markers; `epdAfter` is not read by `branchTrim`. */
function move(uci: string, san: string, children: TreeNode[] = []): TreeNode {
  return {
    uci: Uci.parse(uci),
    san: San.parse(san),
    epdAfter: START_EPD,
    mine: false,
    disabled: false,
    due: false,
    gap: false,
    children,
  };
}
