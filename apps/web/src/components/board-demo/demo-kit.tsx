import { useState } from 'react';
import { useNavigate } from 'react-router';
import { routes } from '../../routes';
import { useToast } from '../../hooks/use-toast';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Card } from '../ui/card';
import { Dialog } from '../ui/dialog';
import { EmptyState } from '../ui/empty-state';
import { Icon } from '../ui/icon';
import { ListRow } from '../ui/list-row';
import { MoveBadge } from '../ui/move-badge';
import { NumberStepper } from '../ui/number-stepper';
import { PanelSection } from '../ui/panel-section';
import { ProgressBar } from '../ui/progress-bar';
import { RowList } from '../ui/row-list';
import { Skeleton } from '../ui/skeleton';
import { Tabs } from '../ui/tabs';
import { WdlBar } from '../ui/wdl-bar';
import styles from './demo-kit.module.css';

/** The rest of the UI kit, below the board controls. */
export function DemoKit() {
  const toast = useToast();
  const navigate = useNavigate();
  const [tab, setTab] = useState<'build' | 'browse' | 'settings'>('build');
  const [weights, setWeights] = useState({ effectiveness: 2, soundness: 2, learnability: 2 });
  const [dialog, setDialog] = useState<'dialog' | 'sheet' | undefined>(undefined);
  const left = 6 - weights.effectiveness - weights.soundness - weights.learnability;
  const stepper = (key: keyof typeof weights, label: string, description: string) => (
    <NumberStepper
      label={label}
      description={description}
      value={weights[key]}
      min={0}
      max={6}
      pips
      canIncrement={left > 0}
      onChange={(value) => setWeights({ ...weights, [key]: value })}
    />
  );
  return (
    <>
      <PanelSection title="Progress">
        <ProgressBar value={0.03} label="Complete" />
        <ProgressBar value={0.42} label="Mastered" tone="success" />
        <ProgressBar value={7 / 10} label="Daily goal" valueLabel="7 / 10" size="sm" />
        <WdlBar results={{ white: 0, draws: 0, black: 0 }} />
        <WdlBar results={{ white: 55, draws: 10, black: 35 }} size="sm" />
      </PanelSection>

      <PanelSection
        title="Autofill this gap"
        actions={<Badge tone={left === 0 ? 'success' : 'accent'}>{left} points left</Badge>}
      >
        <Card tone="inset">
          {stepper('effectiveness', 'Effectiveness', 'More wins')}
          {stepper('soundness', 'Soundness', 'Less risk')}
          {stepper('learnability', 'Learnability', 'More intuitive moves')}
        </Card>
      </PanelSection>

      <PanelSection title="Navigation">
        <Tabs
          items={[
            { id: 'build', label: 'Build' },
            { id: 'browse', label: 'Browse', count: 42 },
            { id: 'settings', label: 'Settings' },
          ]}
          value={tab}
          onChange={setTab}
        />
        <RowList>
          <ListRow
            title="White openings"
            description="3% complete · 12 due"
            leading={<SideSwatch side="white" />}
            to={routes.boardDemo()}
          />
          <ListRow
            title="Black openings"
            description="Not started"
            leading={<SideSwatch side="black" />}
            meta={<Badge>New</Badge>}
            onClick={() => undefined}
          />
          <ListRow title="Read-only row" description="No action" meta="1 in 150" />
        </RowList>
      </PanelSection>

      <PanelSection title="Buttons and badges">
        <div className={styles.row}>
          <Button variant="primary">Primary</Button>
          <Button>Secondary</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="danger" size="sm">
            Delete
          </Button>
          <Button loading>Saving</Button>
          <Button disabled>Disabled</Button>
        </div>
        <div className={styles.badges}>
          <MoveBadge badge="dubious" />
          <MoveBadge badge="mistake" />
          <MoveBadge badge="hidden-gem" />
          <Badge tone="accent">12 due</Badge>
          <Badge tone="success" icon={<Icon name="flame" size={12} />}>
            4 day streak
          </Badge>
          <Badge tone="info">Masters 34%</Badge>
        </div>
      </PanelSection>

      <PanelSection title="Overlays">
        <div className={styles.row}>
          <Button size="sm" onClick={() => setDialog('dialog')}>
            Open dialog
          </Button>
          <Button size="sm" onClick={() => setDialog('sheet')}>
            Open sheet
          </Button>
          <Button
            size="sm"
            onClick={() => toast.show('Could not reach Lichess. Showing cached stats.', { tone: 'danger' })}
          >
            Error toast
          </Button>
        </div>
        <Dialog
          open={dialog !== undefined}
          variant={dialog}
          onClose={() => setDialog(undefined)}
          title={dialog === 'sheet' ? 'Model games' : 'Remove autofilled moves?'}
          description={dialog === 'sheet' ? 'Master games through this position' : 'Moves you added yourself are kept.'}
          footer={
            <>
              <Button onClick={() => setDialog(undefined)}>Cancel</Button>
              <Button variant={dialog === 'sheet' ? 'primary' : 'danger'} onClick={() => setDialog(undefined)}>
                {dialog === 'sheet' ? 'Open game' : 'Remove 18 moves'}
              </Button>
            </>
          }
        >
          {dialog === 'sheet' ? (
            <div className={styles.skeletons}>
              <Skeleton height={52} shape="block" />
              <Skeleton height={52} shape="block" />
              <Skeleton width="60%" />
            </div>
          ) : (
            <p className={styles.muted}>Your coverage drops back to what you built by hand.</p>
          )}
        </Dialog>
      </PanelSection>

      <PanelSection title="Loading and empty">
        <Skeleton width="70%" />
        <Skeleton width="45%" />
        <EmptyState
          icon={<Icon name="book" />}
          title="No games synced"
          description="Add your Lichess or Chess.com username to check your games against your repertoire."
          action={
            <Button variant="primary" onClick={() => void navigate(routes.settings())}>
              Open settings
            </Button>
          }
        />
      </PanelSection>
    </>
  );
}

function SideSwatch({ side }: { readonly side: 'white' | 'black' }) {
  return <span className={styles.swatch} data-side={side} />;
}
