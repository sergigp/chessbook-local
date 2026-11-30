import { useState } from 'react';
import type { SavedMove } from '@chessbook/domain/explorer/saved-move';
import { Badge } from '../../ui/badge';
import { Button } from '../../ui/button';
import { Icon } from '../../ui/icon';
import styles from './builder.module.css';

export interface SavedMoveCardProps {
  readonly move: SavedMove;
  /** label like `3.Bc4` */
  readonly label: string;
  readonly onContinue: () => void;
  readonly onRemove: () => void;
  readonly onToggleDisabled: () => void;
  readonly onSaveNote: (text: string) => void;
  readonly onHover: (hovering: boolean) => void;
}

/** One of my saved moves at this position, with Remove / Disable and the note editor. */
export function SavedMoveCard({
  move,
  label,
  onContinue,
  onRemove,
  onToggleDisabled,
  onSaveNote,
  onHover,
}: SavedMoveCardProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(move.note ?? '');
  const save = () => {
    onSaveNote(draft.trim());
    setEditing(false);
  };
  return (
    <div className={styles.saved} data-disabled={move.disabled || undefined}>
      <button
        type="button"
        className={styles.savedMain}
        onClick={onContinue}
        onMouseEnter={() => onHover(true)}
        onMouseLeave={() => onHover(false)}
        title="Continue down this line"
      >
        <span className={styles.savedCheck} aria-hidden>
          <Icon name="check" size={14} />
        </span>
        <span className={styles.savedSan}>{label}</span>
        {move.source === 'autofill' && <Badge tone="info">Autofilled</Badge>}
        {move.source === 'import' && <Badge>Imported</Badge>}
        {move.disabled && <Badge tone="danger">Disabled</Badge>}
        <span className={styles.savedGo}>
          Continue
          <Icon name="chevron-right" size={15} />
        </span>
      </button>
      {move.note && !editing && <p className={styles.note}>{move.note}</p>}
      {editing ? (
        <div className={styles.noteEditor}>
          <textarea
            className={styles.noteInput}
            value={draft}
            autoFocus
            rows={3}
            maxLength={4000}
            placeholder="Why this move, typical plans, traps to remember…"
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) save();
              if (event.key === 'Escape') {
                event.stopPropagation();
                setEditing(false);
              }
            }}
          />
          <div className={styles.savedActions}>
            <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>
              Cancel
            </Button>
            <Button size="sm" variant="primary" onClick={save}>
              Save note
            </Button>
          </div>
        </div>
      ) : (
        <div className={styles.savedActions}>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setDraft(move.note ?? '');
              setEditing(true);
            }}
          >
            {move.note ? 'Edit note' : 'Add note'}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={onToggleDisabled}
            title="Disabled moves stay saved but are skipped in practice and coverage"
          >
            {move.disabled ? 'Enable' : 'Disable'}
          </Button>
          <Button size="sm" variant="ghost" onClick={onRemove}>
            Remove
          </Button>
        </div>
      )}
    </div>
  );
}
