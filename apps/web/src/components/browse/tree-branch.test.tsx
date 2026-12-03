import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import type { Epd } from '@chessbook/domain/chess/epd';
import type { San } from '@chessbook/domain/chess/san';
import type { Uci } from '@chessbook/domain/chess/uci';
import type { TreeNode } from '@chessbook/domain/repertoire/tree-node';
import { TreeBranch } from '../../components/browse/tree-branch';

describe('TreeBranch', () => {
  const tree = [node('e2e4', [node('e7e5'), node('c7c5')])];

  it('should toggle a fork with its caret', () => {
    const toggled: string[] = [];
    renderTree({ isOpen: () => true, onToggle: (path) => toggled.push(path) });
    fireEvent.click(screen.getByRole('button', { name: 'Collapse' }));
    expect(toggled).toEqual(['e2e4']);
  });

  it('should show every fork open without carets when no expansion is given', () => {
    renderTree(undefined);
    expect({
      carets: screen.queryAllByRole('button').length,
      expanded: screen.getAllByRole('treeitem').map((item) => item.getAttribute('aria-expanded')),
    }).toEqual({ carets: 0, expanded: ['true', null, null] });
  });

  function renderTree(expansion: Parameters<typeof TreeBranch>[0]['expansion']) {
    render(
      <MemoryRouter>
        <ul role="tree">
          <TreeBranch nodes={tree} path={[]} indent={0} repertoireId="r1" expansion={expansion} />
        </ul>
      </MemoryRouter>,
    );
  }
});

function node(uci: string, children: TreeNode[] = []): TreeNode {
  return {
    uci: uci as Uci,
    san: uci as San,
    epdAfter: '8/8/8/8/8/8/8/8 w - -' as Epd,
    mine: false,
    disabled: false,
    due: false,
    gap: false,
    children,
  };
}
