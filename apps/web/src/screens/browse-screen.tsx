import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { TreeBranch } from '../components/browse/tree-branch';
import { Breadcrumb } from '../components/breadcrumb';
import { routes } from '../routes';
import { useRepertoireOverview, useRepertoireTree } from '../queries/repertoires';
import { Button } from '../components/ui/button';
import { EmptyState } from '../components/ui/empty-state';
import { Skeleton } from '../components/ui/skeleton';
import { Segmented } from '../components/ui/segmented';
import page from './page.module.css';
import { countTree, filterTree, type TreeFilter } from '../lib/tree-filter';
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
