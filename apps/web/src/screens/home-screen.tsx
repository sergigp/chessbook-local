import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router';
import type { Side } from '@chessbook/domain/chess/side';
import { PracticeOverview } from '@chessbook/domain/practice/practice-overview';
import type { RepertoireSummary } from '@chessbook/domain/repertoire/repertoire-summary';
import { api, fetchJson, unwrap } from '../api/http';
import { queryKeys } from '../queries/query-keys';
import { routes } from '../routes';
import { useSettings } from '../queries/settings';
import { formatDueIn, formatPercent, plural } from '../lib/repertoire-format';
import { SideIcon } from '../components/ui/side-icon';
import { useInvalidateRepertoire, useRepertoires } from '../queries/repertoires';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Dialog } from '../components/ui/dialog';
import { Icon } from '../components/ui/icon';
import { ProgressBar } from '../components/ui/progress-bar';
import { Skeleton } from '../components/ui/skeleton';
import { Segmented } from '../components/ui/tabs';
import { useToast } from '../components/ui/toast';
import { DailyRing } from '../components/home/daily-ring';
import fields from '../components/ui/fields.module.css';
import page from './page.module.css';
import styles from './home-screen.module.css';

/** `/`: daily practice, repertoires, game review. Sends first-time users to onboarding. */
export function HomeScreen() {
  const { settings, loaded } = useSettings();
  const repertoires = useRepertoires();
  const practice = useQuery({
    queryKey: queryKeys.practiceOverview(),
    queryFn: () => fetchJson('/api/practice/overview', PracticeOverview),
    retry: false,
  });
  const mistakes = useQuery({
    queryKey: queryKeys.gameMistakes(),
    queryFn: () => unwrap(api.api.games.review.$get({ query: { kind: 'mistake' } })),
    retry: false,
  });
  const [adding, setAdding] = useState(false);

  if (loaded && !settings.onboarded) return <Navigate to={routes.onboarding()} replace />;

  const savedTotal = repertoires.data?.reduce((sum, item) => sum + item.savedCount, 0) ?? 0;
  return (
    <div className={page.page}>
      <PracticeHero overview={practice.data} savedTotal={savedTotal} loading={practice.isLoading} />

      <section>
        <h2 className={page.sectionTitle}>Your repertoires</h2>
        <div className={styles.grid}>
          {repertoires.isLoading &&
            [0, 1].map((index) => (
              <div key={index} className={styles.card}>
                <Skeleton width={44} height={44} shape="block" />
                <Skeleton width="50%" height={18} />
                <Skeleton height={8} />
              </div>
            ))}
          {repertoires.data?.map((repertoire) => (
            <RepertoireCard key={repertoire.id} repertoire={repertoire} />
          ))}
          <button type="button" className={styles.addCard} onClick={() => setAdding(true)}>
            <Icon name="plus" size={20} />
            Add a repertoire
          </button>
        </div>
      </section>

      <section>
        <h2 className={page.sectionTitle}>Your online games</h2>
        <Link to={routes.games()} className={styles.reviewCard}>
          <span className={styles.reviewIcon}>
            <Icon name="flame" size={22} />
          </span>
          <span className={styles.reviewText}>
            <span className={styles.reviewTitle}>Correct your opening mistakes</span>
            <span className={page.muted}>
              {mistakes.data === undefined
                ? 'Sync your Lichess and Chess.com games to see where you left your repertoire.'
                : mistakes.data.length === 0
                  ? 'No mistakes found in your synced games. Sync again after you play.'
                  : `${plural(mistakes.data.length, 'game')} where you left your repertoire too early.`}
            </span>
          </span>
          {mistakes.data && mistakes.data.length > 0 && <Badge tone="danger">{mistakes.data.length}</Badge>}
          <Icon name="chevron-right" size={18} className={styles.reviewChevron} />
        </Link>
      </section>

      <AddRepertoireDialog open={adding} onClose={() => setAdding(false)} />
    </div>
  );
}

function PracticeHero({
  overview,
  savedTotal,
  loading,
}: {
  readonly overview: PracticeOverview | undefined;
  readonly savedTotal: number;
  readonly loading: boolean;
}) {
  const due = overview?.dueCount ?? 0;
  const nextDue = formatDueIn(overview?.nextDueAt, new Date());
  const headline =
    due > 0 ? `${plural(due, 'move')} to practice` : savedTotal === 0 ? 'Build your first lines' : 'All caught up';
  const detail =
    due > 0
      ? 'Keep your repertoire fresh: play each move from memory before it fades.'
      : savedTotal === 0
        ? 'Add moves to a repertoire and they will show up here for practice.'
        : nextDue
          ? `${nextDue.replace('Due', 'Next review due')}.`
          : 'Nothing is due right now.';
  return (
    <section className={styles.hero} aria-label="Daily practice">
      <div className={styles.heroText}>
        <h1 className={styles.heroTitle}>{loading ? <Skeleton width={260} height={34} /> : headline}</h1>
        <p className={styles.heroDetail}>{detail}</p>
        <div className={styles.heroActions}>
          {due > 0 ? (
            <Link to={routes.practice()} className={styles.heroButton}>
              Practice {plural(due, 'due move')}
            </Link>
          ) : (
            savedTotal > 0 && (
              <Link to={routes.practice({ all: true })} className={styles.heroSecondary}>
                Practice anyway
              </Link>
            )
          )}
        </div>
      </div>
      <div className={styles.heroStats}>
        <DailyRing done={overview?.practicedToday ?? 0} goal={overview?.dailyGoal ?? 10} />
        <div className={styles.streak} data-active={(overview?.streak ?? 0) > 0 || undefined}>
          <Icon name="flame" size={18} />
          <span>
            <strong>{overview?.streak ?? 0}</strong> day streak
          </span>
        </div>
      </div>
    </section>
  );
}

function RepertoireCard({ repertoire }: { readonly repertoire: RepertoireSummary }) {
  const started = repertoire.savedCount > 0;
  return (
    <Link to={routes.repertoire(repertoire.id)} className={styles.card}>
      <div className={styles.cardTop}>
        <SideIcon side={repertoire.side} size={44} />
        <div className={styles.cardName}>
          <h3>{repertoire.name}</h3>
          <span className={page.muted}>
            {started ? `${plural(repertoire.savedCount, 'move')} saved` : 'Not started'}
          </span>
        </div>
        {repertoire.dueCount > 0 && <Badge tone="accent">{repertoire.dueCount} due</Badge>}
      </div>
      <ProgressBar
        value={started ? (repertoire.coverage ?? 0) : 0}
        label="Complete"
        valueLabel={
          !started ? '0%' : repertoire.coverage === undefined ? 'Calculating…' : formatPercent(repertoire.coverage)
        }
      />
      <ProgressBar value={repertoire.mastery} label="Mastered" tone="success" size="sm" />
    </Link>
  );
}

function AddRepertoireDialog({ open, onClose }: { readonly open: boolean; readonly onClose: () => void }) {
  const navigate = useNavigate();
  const toast = useToast();
  const invalidate = useInvalidateRepertoire();
  const [name, setName] = useState('');
  const [side, setSide] = useState<Side>('white');
  const create = useMutation({
    mutationFn: () => unwrap(api.api.repertoires.$post({ json: { name: name.trim(), side } })),
    onSuccess: async (repertoire) => {
      await invalidate(repertoire.id);
      onClose();
      setName('');
      void navigate(routes.build(repertoire.id));
    },
    onError: (error) => toast.show(error.message, { tone: 'danger' }),
  });
  const valid = name.trim().length > 0 && name.trim().length <= 80;
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Add a repertoire"
      description="For example a second weapon against 1.e4, or a repertoire just for blitz."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" disabled={!valid} loading={create.isPending} onClick={() => create.mutate()}>
            Create and start building
          </Button>
        </>
      }
    >
      <form
        className={styles.addForm}
        onSubmit={(event) => {
          event.preventDefault();
          if (valid) create.mutate();
        }}
      >
        <label className={fields.field}>
          <span className={fields.fieldLabel}>Name</span>
          <input
            className={fields.input}
            value={name}
            autoFocus
            maxLength={80}
            placeholder="Sicilian Najdorf"
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <div className={fields.field}>
          <span className={fields.fieldLabel}>I play with</span>
          <Segmented
            label="Side"
            options={[
              { id: 'white', label: 'White' },
              { id: 'black', label: 'Black' },
            ]}
            value={side}
            onChange={setSide}
          />
        </div>
      </form>
    </Dialog>
  );
}
