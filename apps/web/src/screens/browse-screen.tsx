import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import type { Uci } from '@chessbook/domain/chess/uci';
import type { TreeNode } from '@chessbook/domain/repertoire/tree-node';
import { Breadcrumb } from '../components/breadcrumb';
import { routes } from '../routes';
import { formatIncidence, moveLabel } from '../lib/repertoire-format';
import { useRepertoireOverview, useRepertoireTree } from '../queries/repertoires';
import { Button } from '../components/ui/button';
import { EmptyState } from '../components/ui/empty-state';
import { Icon } from '../components/ui/icon';
import { Skeleton } from '../components/ui/skeleton';
import { Segmented } from '../components/ui/tabs';
import page from './page.module.css';
import { chainFrom, countTree, filterTree, masteryLevel, type TreeFilter } from '../lib/tree-filter';
import styles from './browse-screen.module.css';

/** Forks nested deeper than this start collapsed. */
const OPEN_INDENT = 3;

/** `/repertoires/:id/browse`: the whole repertoire as a collapsible move tree. */
export function BrowseScreen() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const overview = useRepertoireOverview(id);
  const tree = useRepertoireTree(id);
  const [filter, setFilter] = useState<TreeFilter>('all');
  const [toggled, setToggled] = useState<ReadonlySet<string>>(new Set());
  const counts = countTree(tree.data ?? []);
  const nodes = filterTree(tree.data ?? [], filter);

  const toggle = (path: string) =>
    setToggled((current) => {
      const next = new Set(current);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });

  return (
    <div className={page.page}>
      <Breadcrumb
        items={[{ label: overview.data?.name ?? 'Repertoire', to: routes.repertoire(id) }, { label: 'Browse' }]}
      />
      <header className={page.header}>
        <div className={page.headerText}>
          <h1 className={page.title}>Browse {overview.data?.name ?? ''}</h1>
          <p className={page.subtitle}>Every line you have saved. Click a move to open it in the builder.</p>
        </div>
        <Segmented
          label="Show"
          size="sm"
          options={[
            { id: 'all', label: 'All lines' },
            { id: 'gaps', label: `Gaps (${counts.gaps})` },
            { id: 'due', label: `Due (${counts.due})` },
          ]}
          value={filter}
          onChange={setFilter}
        />
      </header>
      <div className={styles.legend} aria-hidden>
        <span>
          <i className={styles.dot} data-level="strong" /> Mastered
        </span>
        <span>
          <i className={styles.dot} data-level="learning" /> Learning
        </span>
        <span>
          <i className={styles.dot} data-level="weak" /> Weak
        </span>
        <span>
          <i className={styles.dot} data-level="new" /> New
        </span>
        <span>
          <span className={styles.dueMark} /> Due for practice
        </span>
        <span>
          <span className={styles.gapTag}>Gap</span> needs an answer
        </span>
      </div>
      {tree.isLoading ? (
        <div className={styles.tree}>
          {[70, 55, 62, 40].map((width) => (
            <Skeleton key={width} width={`${width}%`} height={18} />
          ))}
        </div>
      ) : tree.isError ? (
        <EmptyState
          title="Could not load this repertoire"
          description={tree.error.message}
          action={<Button onClick={() => void tree.refetch()}>Try again</Button>}
        />
      ) : nodes.length === 0 ? (
        <EmptyState
          title={
            filter === 'all' ? 'Nothing saved yet' : filter === 'gaps' ? 'No gaps in your saved lines' : 'Nothing due'
          }
          description={
            filter === 'all'
              ? 'Open the builder and choose your first move.'
              : 'Switch to All lines to see the whole repertoire.'
          }
          action={
            filter === 'all' ? (
              <Button variant="primary" onClick={() => void navigate(routes.build(id))}>
                Start building
              </Button>
            ) : undefined
          }
        />
      ) : (
        <ul className={styles.tree} role="tree" aria-label="Repertoire tree">
          <TreeBranch
            nodes={nodes}
            path={[]}
            indent={0}
            repertoireId={id}
            expansion={
              filter === 'all'
                ? { isOpen: (path, indent) => indent < OPEN_INDENT !== toggled.has(path), onToggle: toggle }
                : undefined
            }
          />
        </ul>
      )}
    </div>
  );
}

/** Which forks are open and how to toggle one; absent, every fork is open and has no caret (a filter is active). */
interface TreeExpansion {
  readonly isOpen: (path: string, indent: number) => boolean;
  readonly onToggle: (path: string) => void;
}

interface BranchProps {
  readonly nodes: readonly TreeNode[];
  readonly path: readonly Uci[];
  readonly indent: number;
  readonly repertoireId: string;
  readonly expansion?: TreeExpansion | undefined;
}

/** Sibling rows; each row is a chain of single-child moves, a fork nests its replies one level deeper. */
export function TreeBranch({ nodes, path, indent, repertoireId, expansion }: BranchProps) {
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
                <Link
                  key={node.uci + index}
                  to={routes.build(repertoireId, lines[index] ?? [])}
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
                </Link>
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
              repertoireId={repertoireId}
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
