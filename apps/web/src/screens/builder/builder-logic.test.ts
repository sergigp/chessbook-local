import { describe, expect, it } from 'vitest';
import type { Epd } from '@chessbook/domain/chess/epd';
import type { San } from '@chessbook/domain/chess/san';
import type { Uci } from '@chessbook/domain/chess/uci';
import type { TreeNode } from '@chessbook/domain/repertoire/tree-node';
import {
  answeredReplies,
  candidateOpeningLabel,
  chooseAutoReply,
  findTreeNode,
  nextTrail,
  replyStatus,
  visibleRows,
} from './builder-logic';

describe('builder logic', () => {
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

  it('should classify replies by whether they need an answer', () => {
    const answered = new Set(['e7e5']);
    expect([
      replyStatus(reply('e7e5', 0.5), answered, 1, 1 / 150),
      replyStatus(reply('c7c5', 0.2), answered, 1, 1 / 150),
      replyStatus(reply('a7a6', 0.001), answered, 1, 1 / 150),
      replyStatus(reply('a7a6', 0.001), answered, undefined, 1 / 150),
    ]).toEqual(['prepared', 'gap', 'rare', 'gap']);
  });

  it('should auto-play the most likely reply still needing an answer', () => {
    const candidates = [reply('e7e5', 0.46), reply('c7c5', 0.17), reply('e7e6', 0.09)];
    expect([
      chooseAutoReply(candidates, new Set(), 1, 1 / 150),
      chooseAutoReply(candidates, new Set(['e7e5']), 1, 1 / 150),
      chooseAutoReply(candidates, new Set(['e7e5', 'c7c5', 'e7e6']), 1, 1 / 150),
      chooseAutoReply([], new Set(), 1, 1 / 150),
    ]).toEqual(['e7e5', 'c7c5', 'e7e5', undefined]);
  });

  it('should drop the opening family the position already shows', () => {
    expect([
      candidateOpeningLabel('Sicilian Defense: Alapin Variation', 'Sicilian Defense'),
      candidateOpeningLabel('Italian Game: Two Knights Defense', 'Italian Game: Giuoco Piano'),
      candidateOpeningLabel('Sicilian Defense', 'Sicilian Defense'),
      candidateOpeningLabel('French Defense', "King's Pawn Game"),
      candidateOpeningLabel(undefined, 'French Defense'),
    ]).toEqual(['Alapin Variation', 'Two Knights Defense', undefined, 'French Defense', undefined]);
  });

  it('should cut rows until expanded', () => {
    expect([visibleRows([1, 2, 3], false, 2), visibleRows([1, 2, 3], true, 2)]).toEqual([
      { shown: [1, 2], hidden: 1 },
      { shown: [1, 2, 3], hidden: 0 },
    ]);
  });

  it('should keep the trail while stepping back along it', () => {
    expect([
      nextTrail(['a', 'b', 'c'], ['a']),
      nextTrail(['a', 'b'], ['a', 'x']),
      nextTrail(['a'], ['a', 'b']),
    ]).toEqual([
      ['a', 'b', 'c'],
      ['a', 'x'],
      ['a', 'b'],
    ]);
  });
});

function reply(uci: string, moveProbability: number) {
  return { uci: uci as Uci, moveProbability };
}

function node(uci: string, mine: boolean, children: TreeNode[] = [], disabled = false): TreeNode {
  return {
    uci: uci as Uci,
    san: uci as San,
    epdAfter: '8/8/8/8/8/8/8/8 w - -' as Epd,
    mine,
    disabled,
    due: false,
    gap: false,
    children,
  };
}
