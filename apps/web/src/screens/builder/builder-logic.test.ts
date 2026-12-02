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
  formatSansFrom,
  nextTrail,
  replacedLine,
  replaceMove,
  replyStatus,
  visibleRows,
} from './builder-logic';

describe('builder logic', () => {
  it('should keep the old move when saving its replacement fails', async () => {
    const steps: string[] = [];
    const outcome = await replaceMove({
      save: () => {
        steps.push('save');
        return Promise.reject(new Error('offline'));
      },
      remove: () => {
        steps.push('remove');
        return Promise.resolve();
      },
    });
    expect(outcome).toEqual({ kind: 'save-failed', error: new Error('offline') });
    expect(steps).toEqual(['save']);
  });

  it('should remove the old move only after its replacement is saved', async () => {
    const steps: string[] = [];
    const outcome = await replaceMove({
      save: () => Promise.resolve(steps.push('save')),
      remove: () => Promise.resolve(steps.push('remove')),
    });
    expect(outcome).toEqual({ kind: 'replaced' });
    expect(steps).toEqual(['save', 'remove']);
  });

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

  it('should number a SAN line from any ply', () => {
    expect([formatSansFrom(4, ['Bf4', 'e6', 'e3']), formatSansFrom(5, ['e6', 'e3', 'Nf6'])]).toEqual([
      '3.Bf4 e6 4.e3',
      '3…e6 4.e3 Nf6',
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
