import { describe, expect, it } from 'vitest';
import type { Epd } from '@chessbook/domain/chess/epd';
import type { San } from '@chessbook/domain/chess/san';
import type { Uci } from '@chessbook/domain/chess/uci';
import type { TreeNode } from '@chessbook/domain/repertoire/tree-node';
import { chainFrom, countTree, filterTree, masteryLevel } from './tree-filter';

describe('tree filter', () => {
  const tree = [
    node('e2e4', { mine: true }, [
      node('e7e5', {}, [node('g1f3', { mine: true, due: true })]),
      node('c7c5', { gap: true }),
      node('e7e6', {}, [node('d2d4', { mine: true })]),
    ]),
  ];

  it('should keep matching nodes with their ancestors', () => {
    expect([paths(filterTree(tree, 'gaps')), paths(filterTree(tree, 'due')), paths(filterTree(tree, 'all'))]).toEqual([
      ['e2e4', 'e2e4 c7c5'],
      ['e2e4', 'e2e4 e7e5', 'e2e4 e7e5 g1f3'],
      ['e2e4', 'e2e4 e7e5', 'e2e4 e7e5 g1f3', 'e2e4 c7c5', 'e2e4 e7e6', 'e2e4 e7e6 d2d4'],
    ]);
  });

  it('should follow single replies until a fork', () => {
    const line = node('d2d4', {}, [node('d7d5', {}, [node('c2c4', {}, [node('e7e6', {}), node('c7c6', {})])])]);
    expect(chainFrom(line).map((move) => move.uci)).toEqual(['d2d4', 'd7d5', 'c2c4']);
  });

  it('should count gaps and due moves', () => {
    expect(countTree(tree)).toEqual({ gaps: 1, due: 1 });
  });

  it('should bucket mastery of my moves', () => {
    expect([
      masteryLevel({ mine: false, mastery: 1 }),
      masteryLevel({ mine: true, mastery: undefined }),
      masteryLevel({ mine: true, mastery: 0.3 }),
      masteryLevel({ mine: true, mastery: 0.7 }),
      masteryLevel({ mine: true, mastery: 0.95 }),
    ]).toEqual(['none', 'new', 'weak', 'learning', 'strong']);
  });
});

function paths(nodes: readonly TreeNode[], prefix: string[] = []): string[] {
  return nodes.flatMap((child) => {
    const path = [...prefix, child.uci];
    return [path.join(' '), ...paths(child.children, path)];
  });
}

function node(uci: string, flags: Partial<TreeNode>, children: TreeNode[] = []): TreeNode {
  return {
    uci: uci as Uci,
    san: uci as San,
    epdAfter: '8/8/8/8/8/8/8/8 w - -' as Epd,
    mine: false,
    disabled: false,
    due: false,
    gap: false,
    ...flags,
    children,
  };
}
