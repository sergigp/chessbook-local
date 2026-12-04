import type { Uci } from '@chessbook/domain/chess/uci';
import type { TreeNode } from '@chessbook/domain/repertoire/tree-node';
import { lineKey } from '../../lib/line-param';
import { moveLabel } from '../../lib/move-notation';
import { formatIncidence } from '../../lib/percent';
import { chainFrom, masteryLevel } from '../../lib/tree-filter';
import { Icon } from '../ui/icon';
import styles from './tree.module.css';

/** Which forks are open and how to toggle one; absent, every fork is open and has no caret (a filter is active). */
export interface TreeExpansion {
  readonly isOpen: (path: string, indent: number) => boolean;
  readonly onToggle: (path: string) => void;
}

interface BranchProps {
  readonly nodes: readonly TreeNode[];
  readonly path: readonly Uci[];
  readonly indent: number;
  /** `lineKey` of the selected move; that move button gets `aria-current="true"` */
  readonly selected?: string | undefined;
  /** a move button was clicked: its line from the start position */
  readonly onSelect: (line: Uci[]) => void;
  readonly expansion?: TreeExpansion | undefined;
}

/** Sibling rows; each row is a chain of single-child moves, a fork nests its replies one level deeper. */
export function TreeBranch({ nodes, path, indent, selected, onSelect, expansion }: BranchProps) {
  return nodes.map((first) => {
    const chain = chainFrom(first);
    const lines = chain.map((_, index): Uci[] => [...path, ...chain.slice(0, index + 1).map((node) => node.uci)]);
    const end = chain.at(-1) ?? first;
    const endLine = lines.at(-1) ?? [...path, first.uci];
    const key = endLine.join(',');
    const forks = end.children.length > 1;
    const open = !forks || !expansion || expansion.isOpen(key, indent);
    return (
      <li key={key} role="treeitem" aria-expanded={forks ? open : undefined}>
        <div className={styles.row} style={{ paddingLeft: `${indent * 20 + 4}px` }}>
          {forks && expansion ? (
            <button
              type="button"
              className={styles.caret}
              data-open={open || undefined}
              onClick={() => expansion.onToggle(key)}
              aria-label={open ? 'Collapse' : 'Expand'}
            >
              <Icon name="chevron-right" size={14} />
            </button>
          ) : (
            <span className={styles.caretSpace} />
          )}
          <span className={styles.chain}>
            {chain.map((node, index) => {
              const ply = path.length + index;
              const level = masteryLevel(node);
              return (
                <button
                  type="button"
                  key={node.uci + index}
                  onClick={() => onSelect(lines[index] ?? [])}
                  aria-current={selected !== undefined && lineKey(lines[index] ?? []) === selected ? true : undefined}
                  className={styles.move}
                  data-mine={node.mine || undefined}
                  data-disabled={node.disabled || undefined}
                  title={
                    node.incidence !== undefined ? `Reached in ${formatIncidence(node.incidence)} of games` : undefined
                  }
                >
                  {level !== 'none' && <i className={styles.dot} data-level={level} title={masteryTitle(node)} />}
                  <span className={styles.san}>{chainLabel(ply, node.san, index === 0)}</span>
                  {node.due && node.mine && (
                    <span className={styles.dueMark} title="Due for practice" aria-label="due" />
                  )}
                  {node.gap && <span className={styles.gapTag}>Gap</span>}
                </button>
              );
            })}
          </span>
          {first.incidence !== undefined && (
            <span className={styles.incidence}>{formatIncidence(first.incidence)}</span>
          )}
        </div>
        {forks && open && (
          <ul role="group" className={styles.group}>
            <TreeBranch
              nodes={end.children}
              path={endLine}
              indent={indent + 1}
              selected={selected}
              onSelect={onSelect}
              expansion={expansion}
            />
          </ul>
        )}
      </li>
    );
  });
}

/** `2.Nf3`, `Nc6`, or `2…Nc6` when a row starts with a Black move. */
function chainLabel(ply: number, san: string, first: boolean): string {
  return ply % 2 === 0 || first ? moveLabel(ply, san) : san;
}

function masteryTitle(node: TreeNode): string {
  return node.mastery === undefined ? 'Not practised yet' : `${Math.round(node.mastery * 100)}% recall`;
}
