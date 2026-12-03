import { useCallback, useEffect } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import type { Uci } from '@chessbook/domain/chess/uci';
import { Breadcrumb } from '../components/breadcrumb';
import { routes } from '../routes';
import { formatPercent } from '../lib/percent';
import { parseLineParam } from '../lib/line-param';
import { useRepertoireOverview } from '../queries/repertoires';
import { Button } from '../components/ui/button';
import { EmptyState } from '../components/ui/empty-state';
import { BuilderView } from '../components/builder/builder-view';

/** `/repertoires/:id/build?line=…` — the builder for one repertoire; the line lives in the URL. */
export function BuilderScreen() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const line = parseLineParam(searchParams.get('line') ?? undefined);
  const overview = useRepertoireOverview(id);

  const onNavigate = useCallback(
    (next: Uci[]) => void navigate(routes.build(id, next), { replace: true }),
    [navigate, id],
  );

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      const target = event.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA'].includes(target.tagName)) return;
      void navigate(routes.repertoire(id));
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [id, navigate]);

  if (overview.isError) {
    return (
      <EmptyState
        title="Repertoire not found"
        description="It may have been deleted."
        action={<Button onClick={() => void navigate(routes.home())}>Back to home</Button>}
      />
    );
  }
  const data = overview.data;
  return (
    <>
      <Breadcrumb
        items={[
          { label: data?.name ?? 'Repertoire', to: routes.repertoire(id) },
          { label: 'Build' },
          {
            label:
              data?.coverage === undefined
                ? data?.updating
                  ? 'Calculating…'
                  : ''
                : `${formatPercent(data.coverage)} complete`,
          },
        ].filter((item) => item.label !== '')}
      />
      {data && (
        <BuilderView
          repertoireId={id}
          side={data.side}
          line={line}
          onNavigate={onNavigate}
          threshold={data.threshold}
          biggestGap={data.biggestGap}
          backTo={routes.repertoire(id)}
        />
      )}
    </>
  );
}
