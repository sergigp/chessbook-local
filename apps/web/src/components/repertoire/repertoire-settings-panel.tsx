import { useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import type { RepertoireOverview } from '@chessbook/domain/repertoire/repertoire-overview';
import type { RepertoirePatch } from '../../api/repertoires';
import { routes } from '../../routes';
import { useSettings } from '../../queries/settings';
import { CoverageDepthPicker } from './coverage-depth-picker';
import { plural } from '../../lib/plural';
import { repertoireConfirmCopy, type RepertoireConfirm } from '../../lib/repertoire-confirm';
import { TextField } from '../ui/text-field';
import { useImportFromStoredGames } from '../../queries/imports';
import {
  useDeleteRepertoire,
  useRemoveAutofilled,
  useTrimRepertoire,
  useUpdateRepertoire,
} from '../../queries/repertoires';
import { Button } from '../ui/button';
import { Dialog } from '../ui/dialog';
import { Card } from '../ui/card';
import { useToast } from '../../hooks/use-toast';
import styles from './repertoire.module.css';

/** Name, coverage depth, import / export and the danger zone of one repertoire. */
export function RepertoireSettingsPanel({ overview }: { readonly overview: RepertoireOverview }) {
  const id = overview.id;
  const navigate = useNavigate();
  const toast = useToast();
  const { settings } = useSettings();
  const [confirm, setConfirm] = useState<RepertoireConfirm | undefined>(undefined);
  const copy = confirm && repertoireConfirmCopy(confirm, overview);

  const update = useUpdateRepertoire(id);
  const importGames = useImportFromStoredGames(id);
  const removeAutofilled = useRemoveAutofilled(id);
  const trim = useTrimRepertoire(id);
  const remove = useDeleteRepertoire(id);
  const onError = (error: Error) => toast.show(error.message, { tone: 'danger' });

  const save = (patch: RepertoirePatch) =>
    update.mutate(patch, { onSuccess: () => toast.show('Saved', { tone: 'success', duration: 1500 }), onError });

  const importFromGames = () =>
    importGames.mutate(undefined, {
      onSuccess: (delta) =>
        toast.show(
          delta.added === 0
            ? 'No new moves: sync your games first, or you already have them all'
            : `Added ${plural(delta.added, 'move')} from your games`,
          { tone: delta.added === 0 ? 'neutral' : 'success' },
        ),
      onError,
    });

  const done = (message: string) => {
    setConfirm(undefined);
    toast.show(message, { tone: 'success' });
  };

  const confirmed = (kind: RepertoireConfirm['kind']) => {
    switch (kind) {
      case 'delete':
        return remove.mutate(undefined, {
          onSuccess: () => {
            toast.show(`Deleted ${overview.name}`);
            void navigate(routes.home());
          },
          onError,
        });
      case 'remove-autofilled':
        return removeAutofilled.mutate(undefined, {
          onSuccess: (delta) => done(`Removed ${plural(delta.removed, 'move')}`),
          onError,
        });
      case 'trim':
        return trim.mutate(false, { onSuccess: (delta) => done(`Trimmed ${plural(delta.removed, 'move')}`), onError });
      default: {
        const never: never = kind;
        return never;
      }
    }
  };

  const startTrim = () =>
    trim.mutate(true, {
      onSuccess: (delta) =>
        delta.removed === 0
          ? toast.show('Nothing to trim: every move is still needed')
          : setConfirm({ kind: 'trim', count: delta.removed }),
      onError,
    });

  return (
    <div className={styles.settings}>
      <Card>
        <TextField
          label="Name"
          value={overview.name}
          maxLength={80}
          validate={(value) => (value.trim() ? undefined : 'Give it a name')}
          onCommit={(name) => save({ name: name.trim() })}
        />
      </Card>

      <Card title="Coverage depth">
        <p className={styles.metricNote}>
          Which positions need an answer. Deeper coverage means fewer surprises and more moves to learn.
        </p>
        <CoverageDepthPicker
          value={overview.ownThreshold}
          globalThreshold={settings.coverageThreshold}
          onChange={(threshold) => save({ coverageThreshold: threshold ?? null })}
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
          <Button loading={importGames.isPending} onClick={importFromGames}>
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
        title={copy?.title}
        description={copy?.description}
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirm(undefined)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={remove.isPending || removeAutofilled.isPending || trim.isPending}
              onClick={() => {
                if (confirm) confirmed(confirm.kind);
              }}
            >
              {copy?.action}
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
