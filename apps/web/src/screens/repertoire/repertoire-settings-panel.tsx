import { useMutation } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import type { RepertoireOverview } from '@chessbook/domain/repertoire/repertoire-overview';
import { api, unwrap } from '../../app/api-client';
import { routes } from '../../app/routes';
import { useSettings } from '../../app/use-settings';
import { CoverageDepthPicker } from '../../repertoire/coverage-depth-picker';
import { plural } from '../../repertoire/format';
import { TextField } from '../../repertoire/text-field';
import { useInvalidateRepertoire } from '../../repertoire/use-repertoire-queries';
import { Button } from '../../ui/button';
import { Dialog } from '../../ui/dialog';
import { Card } from '../../ui/panel';
import { useToast } from '../../ui/toast';
import styles from './repertoire.module.css';

type Confirm =
  | { readonly kind: 'remove-autofilled' }
  | { readonly kind: 'trim'; readonly count: number }
  | { readonly kind: 'delete' };

/** Name, coverage depth, import / export and the danger zone of one repertoire. */
export function RepertoireSettingsPanel({ overview }: { readonly overview: RepertoireOverview }) {
  const id = overview.id;
  const navigate = useNavigate();
  const toast = useToast();
  const invalidate = useInvalidateRepertoire();
  const { settings } = useSettings();
  const [confirm, setConfirm] = useState<Confirm | undefined>(undefined);
  const globalOneIn = Math.round(1 / settings.coverageThreshold);
  const ownThreshold = Math.round(1 / overview.threshold) === globalOneIn ? undefined : overview.threshold;

  const update = useMutation({
    mutationFn: (patch: { name?: string; coverageThreshold?: number | null }) =>
      unwrap(api.api.repertoires[':id'].$patch({ param: { id }, json: patch })),
    onSuccess: () => {
      void invalidate(id);
      toast.show('Saved', { tone: 'success', duration: 1500 });
    },
    onError: (error) => toast.show(error.message, { tone: 'danger' }),
  });
  const importGames = useMutation({
    mutationFn: () =>
      unwrap(api.api.games['import-repertoire'].$post({ json: { repertoireId: id, source: 'all', minGames: 3 } })),
    onSuccess: (delta) => {
      void invalidate(id);
      toast.show(
        delta.added === 0
          ? 'No new moves: sync your games first, or you already have them all'
          : `Added ${plural(delta.added, 'move')} from your games`,
        { tone: delta.added === 0 ? 'neutral' : 'success' },
      );
    },
    onError: (error) => toast.show(error.message, { tone: 'danger' }),
  });
  const removeAutofilled = useMutation({
    mutationFn: () => unwrap(api.api.repertoires[':id'].autofill.$delete({ param: { id } })),
    onSuccess: (delta) => done(`Removed ${plural(delta.removed, 'move')}`),
    onError: (error) => toast.show(error.message, { tone: 'danger' }),
  });
  const trim = useMutation({
    mutationFn: (dryRun: boolean) => unwrap(api.api.repertoires[':id'].trim.$post({ param: { id }, json: { dryRun } })),
    onError: (error) => toast.show(error.message, { tone: 'danger' }),
  });
  const remove = useMutation({
    mutationFn: async () => {
      const res = await api.api.repertoires[':id'].$delete({ param: { id } });
      if (!res.ok) throw new Error('Could not delete the repertoire');
    },
    onSuccess: async () => {
      await invalidate(id);
      toast.show(`Deleted ${overview.name}`);
      void navigate(routes.home());
    },
    onError: (error) => toast.show(error.message, { tone: 'danger' }),
  });

  const done = (message: string) => {
    setConfirm(undefined);
    void invalidate(id);
    toast.show(message, { tone: 'success' });
  };

  const startTrim = () =>
    trim.mutate(true, {
      onSuccess: (delta) =>
        delta.removed === 0
          ? toast.show('Nothing to trim: every move is still needed')
          : setConfirm({ kind: 'trim', count: delta.removed }),
    });

  return (
    <div className={styles.settings}>
      <Card>
        <TextField
          label="Name"
          value={overview.name}
          maxLength={80}
          validate={(value) => (value.trim() ? undefined : 'Give it a name')}
          onCommit={(name) => update.mutate({ name: name.trim() })}
        />
      </Card>

      <Card title="Coverage depth">
        <p className={styles.metricNote}>
          Which positions need an answer. Deeper coverage means fewer surprises and more moves to learn.
        </p>
        <CoverageDepthPicker
          value={ownThreshold}
          globalThreshold={settings.coverageThreshold}
          onChange={(threshold) => update.mutate({ coverageThreshold: threshold ?? null })}
        />
      </Card>

      <Card title="Import and export">
        <SettingRow title="Import" description="Add moves from a PGN file, a Lichess study or your online games.">
          <Link to={routes.importInto(id)} className={styles.secondaryLink}>
            Import…
          </Link>
        </SettingRow>
        <SettingRow
          title="Build from my games"
          description="Adds the moves you play most often in your synced games (at least 3 times)."
        >
          <Button loading={importGames.isPending} onClick={() => importGames.mutate()}>
            Import from my games
          </Button>
        </SettingRow>
        <SettingRow title="Export to PGN" description="Every line with your notes, ready for any chess tool.">
          <a href={`/api/repertoires/${id}/export`} download className={styles.secondaryLink}>
            Download PGN
          </a>
        </SettingRow>
      </Card>

      <Card title="Danger zone" className={styles.danger}>
        <div className={styles.dangerRows}>
          <SettingRow
            title="Remove autofilled moves"
            description={
              overview.autofilledCount > 0
                ? `${plural(overview.autofilledCount, 'move')} were added by autofill.`
                : 'No autofilled moves.'
            }
          >
            <Button
              variant="secondary"
              disabled={overview.autofilledCount === 0}
              onClick={() => setConfirm({ kind: 'remove-autofilled' })}
            >
              Remove autofilled
            </Button>
          </SettingRow>
          <SettingRow
            title="Trim unnecessary moves"
            description="Removes autofilled and imported lines too rare to matter at your coverage depth."
          >
            <Button loading={trim.isPending && !confirm} onClick={startTrim}>
              Trim…
            </Button>
          </SettingRow>
          <SettingRow title="Delete repertoire" description="Removes every move, note and practice history.">
            <Button variant="danger" onClick={() => setConfirm({ kind: 'delete' })}>
              Delete
            </Button>
          </SettingRow>
        </div>
      </Card>

      <Dialog
        open={confirm !== undefined}
        onClose={() => setConfirm(undefined)}
        title={
          confirm?.kind === 'delete'
            ? `Delete ${overview.name}?`
            : confirm?.kind === 'trim'
              ? `Trim ${plural(confirm.count, 'move')}?`
              : 'Remove autofilled moves?'
        }
        description={
          confirm?.kind === 'delete'
            ? 'Every move, note and practice history of this repertoire is removed. This cannot be undone.'
            : confirm?.kind === 'trim'
              ? 'These moves are below half your coverage threshold. Moves you added by hand are kept.'
              : `${plural(overview.autofilledCount, 'autofilled move')} and the lines after them are removed. Moves you added yourself stay.`
        }
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirm(undefined)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={remove.isPending || removeAutofilled.isPending || trim.isPending}
              onClick={() => {
                if (confirm?.kind === 'delete') remove.mutate();
                else if (confirm?.kind === 'remove-autofilled') removeAutofilled.mutate();
                else if (confirm?.kind === 'trim')
                  trim.mutate(false, { onSuccess: (delta) => done(`Trimmed ${plural(delta.removed, 'move')}`) });
              }}
            >
              {confirm?.kind === 'delete'
                ? 'Delete repertoire'
                : confirm?.kind === 'trim'
                  ? 'Trim moves'
                  : 'Remove moves'}
            </Button>
          </>
        }
      />
    </div>
  );
}

function SettingRow({
  title,
  description,
  children,
}: {
  readonly title: string;
  readonly description: string;
  readonly children: ReactNode;
}) {
  return (
    <div className={styles.settingRow}>
      <div className={styles.settingText}>
        <span className={styles.settingTitle}>{title}</span>
        <span className={styles.metricNote}>{description}</span>
      </div>
      {children}
    </div>
  );
}
