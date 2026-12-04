import { useMemo, useState } from 'react';
import { epdAfterLine } from '@chessbook/domain/chess/position';
import { Breadcrumb } from '../components/breadcrumb';
import { BoardLayout } from '../components/board/board-layout';
import { Chessboard } from '../components/board/chessboard';
import { SidePanel } from '../components/board/side-panel';
import { ConnectAccountsNotice } from '../components/games/connect-accounts-notice';
import { GapsTab } from '../components/games/gaps-tab';
import { MistakesTab } from '../components/games/mistakes-tab';
import { PerformanceTab } from '../components/games/performance-tab';
import { SelectedDetails } from '../components/games/selected-details';
import { SyncGamesButton } from '../components/games/sync-games-button';
import { Tabs } from '../components/ui/tabs';
import { useSyncGamesWithToast } from '../hooks/use-sync-games-with-toast';
import { accountsSubtitle, boardViewOf, connectedAccounts, selectedRow, type GamesTab } from '../lib/game-review';
import { toGapRows, toMistakeRows, toPerformanceRows } from '../lib/game-review-rows';
import { useGameReview, useOpeningPerformance } from '../queries/games';
import { useSettings } from '../queries/settings';
import { routes } from '../routes';
import styles from './games-screen.module.css';

/** `/games`: sync my online games and review where they left my repertoire. */
export function GamesScreen() {
  const { settings, loaded } = useSettings();
  const [tab, setTab] = useState<GamesTab>('mistakes');
  const [selectedId, setSelectedId] = useState<string | undefined>(undefined);
  const review = useGameReview();
  const performance = useOpeningPerformance();
  const sync = useSyncGamesWithToast();

  const now = useMemo(() => new Date(), []);
  const mistakes = useMemo(() => toMistakeRows(review.data ?? [], now), [review.data, now]);
  const gaps = useMemo(() => toGapRows(review.data ?? []), [review.data]);
  const performanceRows = useMemo(() => toPerformanceRows(performance.data ?? []), [performance.data]);

  const selected = selectedRow(tab, selectedId, { mistakes, gaps, performance: performanceRows });
  const view = boardViewOf(selected);
  const accounts = connectedAccounts(settings);
  const connected = accounts.length > 0;

  const changeTab = (next: GamesTab) => {
    setTab(next);
    setSelectedId(undefined);
  };

  return (
    <>
      <Breadcrumb items={[{ label: 'Home', to: routes.home() }, { label: 'My games' }]} />
      <BoardLayout
        board={
          <Chessboard
            epd={epdAfterLine([...view.line]) ?? ''}
            orientation={view.orientation}
            movableColor="none"
            lastMove={view.line.at(-1)}
            arrows={view.arrows}
            animation={settings.animation}
            sound={false}
          />
        }
        underBoard={<SelectedDetails selected={selected} view={view} />}
        panel={
          <SidePanel
            title="Review your games"
            subtitle={accountsSubtitle(accounts, loaded)}
            backTo={routes.home()}
            actions={connected && <SyncGamesButton pending={sync.isPending} onSync={sync.run} />}
          >
            {loaded && !connected ? (
              <ConnectAccountsNotice />
            ) : (
              <div className={styles.body}>
                <Tabs
                  label="Game review"
                  value={tab}
                  onChange={changeTab}
                  items={[
                    { id: 'mistakes', label: 'Mistakes', count: review.data ? mistakes.length : undefined },
                    { id: 'gaps', label: 'Gaps', count: review.data ? gaps.length : undefined },
                    { id: 'performance', label: 'Performance' },
                  ]}
                />
                {tab === 'mistakes' && (
                  <MistakesTab
                    rows={mistakes}
                    loading={review.isPending}
                    error={review.error?.message}
                    selectedId={selected?.row.id}
                    onSelect={setSelectedId}
                    onSync={sync.run}
                  />
                )}
                {tab === 'gaps' && (
                  <GapsTab
                    rows={gaps}
                    loading={review.isPending}
                    error={review.error?.message}
                    selectedId={selected?.row.id}
                    onSelect={setSelectedId}
                  />
                )}
                {tab === 'performance' && (
                  <PerformanceTab
                    rows={performanceRows}
                    loading={performance.isPending}
                    error={performance.error?.message}
                    selectedId={selected?.row.id}
                    onSelect={setSelectedId}
                  />
                )}
              </div>
            )}
          </SidePanel>
        }
      />
    </>
  );
}
