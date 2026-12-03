import { useLocation, useNavigate, useParams } from 'react-router';
import { Breadcrumb } from '../components/breadcrumb';
import { routes } from '../routes';
import { plural } from '../lib/repertoire-format';
import { SideIcon } from '../components/ui/side-icon';
import { useRepertoireOverview } from '../queries/repertoires';
import { Button } from '../components/ui/button';
import { EmptyState } from '../components/ui/empty-state';
import { Skeleton } from '../components/ui/skeleton';
import { Tabs } from '../components/ui/tabs';
import page from './page.module.css';
import { RepertoireOverviewPanel } from '../components/repertoire/repertoire-overview-panel';
import { RepertoireSettingsPanel } from '../components/repertoire/repertoire-settings-panel';

type Tab = 'overview' | 'build' | 'browse' | 'settings';

/** `/repertoires/:id` (overview) and `/repertoires/:id/settings`. */
export function RepertoireScreen() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const tab: Tab = pathname.endsWith('/settings') ? 'settings' : 'overview';
  const overview = useRepertoireOverview(id);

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
  const openTab = (next: Tab) => {
    const target = {
      overview: routes.repertoire(id),
      build: routes.build(id, data?.biggestGap?.line ?? []),
      browse: routes.browse(id),
      settings: routes.repertoireSettings(id),
    }[next];
    void navigate(target);
  };

  return (
    <div className={page.page}>
      <Breadcrumb
        items={[
          { label: data?.name ?? 'Repertoire', to: tab === 'settings' ? routes.repertoire(id) : undefined },
          ...(tab === 'settings' ? [{ label: 'Settings' }] : []),
        ]}
      />
      <header className={page.header}>
        {data ? <SideIcon side={data.side} size={52} /> : <Skeleton width={52} height={52} shape="block" />}
        <div className={page.headerText}>
          <h1 className={page.title}>{data?.name ?? <Skeleton width={220} height={30} />}</h1>
          <p className={page.subtitle}>
            {data
              ? `Playing ${data.side}, ${data.savedCount === 0 ? 'no moves yet' : `${plural(data.savedCount, 'move')} saved`}`
              : ' '}
          </p>
        </div>
      </header>
      <Tabs
        label="Repertoire sections"
        items={[
          { id: 'overview', label: 'Overview' },
          { id: 'build', label: 'Build' },
          { id: 'browse', label: 'Browse' },
          { id: 'settings', label: 'Settings' },
        ]}
        value={tab}
        onChange={openTab}
      />
      {tab === 'overview' ? (
        <RepertoireOverviewPanel id={id} overview={data} />
      ) : (
        data && <RepertoireSettingsPanel overview={data} />
      )}
    </div>
  );
}
