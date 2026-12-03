import { describe, expect, it } from 'vitest';
import type { Epd } from '@chessbook/domain/chess/epd';
import type { San } from '@chessbook/domain/chess/san';
import type { Uci } from '@chessbook/domain/chess/uci';
import type { TreeNode } from '@chessbook/domain/repertoire/tree-node';
import { answeredReplies, findTreeNode, replacedLine } from './repertoire-tree';

describe('repertoire tree', () => {
  it('should describe the saved line a replacement would remove', () => {
    const tree = [
      node('d2d4', true, [
        node('d7d5', false, [
          node('c1f4', true, [node('e7e6', false, [node('e2e3', true)]), node('c7c5', false, [node('e2e3', true)])]),
        ]),
      ]),
    ];
    expect([replacedLine(tree, ['d2d4', 'd7d5'], 'c1f4'), replacedLine(tree, ['d2d4', 'd7d5'], 'g1f3')]).toEqual([
      { sans: ['c1f4', 'e7e6', 'e2e3'], ownMoves: 3 },
      undefined,
    ]);
  });

  it('should find the tree node reached by a line', () => {
    const tree = [node('e2e4', true, [node('e7e5', false, [node('g1f3', true)])])];
    expect([
      findTreeNode(tree, [])?.children.map((child) => child.uci),
      findTreeNode(tree, ['e2e4'])?.children.map((child) => child.uci),
      findTreeNode(tree, ['d2d4']),
    ]).toEqual([['e2e4'], ['e7e5'], undefined]);
  });

  it('should list the replies that have an enabled answer', () => {
    const tree = [
      node('e2e4', true, [
        node('e7e5', false, [node('g1f3', true)]),
        node('c7c5', false, [node('g1f3', true, [], true)]),
        node('e7e6', false),
      ]),
    ];
    expect([...answeredReplies(tree, ['e2e4'])]).toEqual(['e7e5']);
  });

  it('should list the answered replies of a transposed position reached by another move order', () => {
    const shared = 'shared position';
    const tree = [
      node('g1f3', true, [
        node('g8f6', false, [
          node('c2c4', true, [node('e7e6', false, [node('d2d4', true)]), node('g7g6', false)], false, shared),
        ]),
      ]),
      node('c2c4', true, [node('g8f6', false, [node('g1f3', true, [], false, shared)])]),
    ];
    expect([
      [...answeredReplies(tree, ['c2c4', 'g8f6', 'g1f3'])],
      findTreeNode(tree, ['c2c4', 'g8f6', 'g1f3', 'e7e6'])?.children.map((child) => child.uci),
    ]).toEqual([['e7e6'], ['d2d4']]);
  });
});

function node(uci: string, mine: boolean, children: TreeNode[] = [], disabled = false, epdAfter = uci): TreeNode {
  return {
    uci: uci as Uci,
    san: uci as San,
    epdAfter: epdAfter as Epd,
    mine,
    disabled,
    due: false,
    gap: false,
    children,
  };
}
