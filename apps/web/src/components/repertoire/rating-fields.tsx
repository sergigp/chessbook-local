import { useState, type CSSProperties } from 'react';
import type { RatingSystem } from '@chessbook/domain/settings/rating-system';
import type { TimeControl } from '@chessbook/domain/settings/time-control';
import { api, unwrap } from '../../api/http';
import { Button } from '../ui/button';
import { Segmented } from '../ui/tabs';
import styles from '../ui/fields.module.css';

export interface RatingValue {
  readonly rating: number;
  readonly ratingSystem: RatingSystem;
  readonly timeControl: TimeControl;
}

export const RATING_MIN = 400;
export const RATING_MAX = 3200;
const RATING_STEP = 25;

const PLATFORMS: readonly { readonly id: RatingSystem; readonly label: string }[] = [
  { id: 'chesscom', label: 'Chess.com' },
  { id: 'lichess', label: 'Lichess' },
  { id: 'fide', label: 'FIDE' },
  { id: 'uscf', label: 'USCF' },
];

const TIME_CONTROLS: readonly { readonly id: TimeControl; readonly label: string }[] = [
  { id: 'bullet', label: 'Bullet' },
  { id: 'blitz', label: 'Blitz' },
  { id: 'rapid', label: 'Rapid' },
  { id: 'classical', label: 'Classical' },
];

type DetectedRatings = Partial<Record<TimeControl, number>>;

export interface RatingFieldsProps {
  readonly value: RatingValue;
  /** called on every committed change (slider release, segment click, detection) */
  readonly onChange: (patch: Partial<RatingValue>) => void;
  /** Chess.com username used for detection, when configured */
  readonly chesscomUsername?: string | undefined;
}

/**
 * Rating slider + platform + time control, with "Detect from Chess.com" filling all three.
 *
 * @example <RatingFields value={settings} chesscomUsername={settings.chesscomUsername} onChange={(p) => update.mutate(p)} />
 */
export function RatingFields({ value, onChange, chesscomUsername }: RatingFieldsProps) {
  const [draft, setDraft] = useState(value.rating);
  const [synced, setSynced] = useState(value.rating);
  const [detected, setDetected] = useState<DetectedRatings | undefined>(undefined);
  const [detecting, setDetecting] = useState(false);
  const [detectError, setDetectError] = useState<string | undefined>(undefined);
  if (synced !== value.rating) {
    setSynced(value.rating);
    setDraft(value.rating);
  }

  const commit = () => {
    if (draft !== value.rating) onChange({ rating: draft });
  };

  const detect = async () => {
    setDetecting(true);
    setDetectError(undefined);
    try {
      const ratings = (await unwrap(api.api.games.ratings.$get({ query: { source: 'chesscom' } }))) as DetectedRatings;
      const best = preferredTimeControl(ratings);
      setDetected(ratings);
      if (best)
        onChange({ rating: clampRating(ratings[best] ?? value.rating), ratingSystem: 'chesscom', timeControl: best });
      else setDetectError('No rated games found on Chess.com.');
    } catch (error) {
      setDetectError(error instanceof Error ? error.message : 'Could not reach Chess.com.');
    } finally {
      setDetecting(false);
    }
  };

  return (
    <div className={styles.ratingFields}>
      <div className={styles.ratingHeader}>
        <output className={styles.ratingValue} aria-live="polite">
          {draft}
        </output>
        {chesscomUsername && (
          <Button size="sm" variant="secondary" loading={detecting} onClick={() => void detect()}>
            Detect from Chess.com
          </Button>
        )}
      </div>
      <input
        className={styles.slider}
        type="range"
        min={RATING_MIN}
        max={RATING_MAX}
        step={RATING_STEP}
        value={draft}
        aria-label="Rating"
        onChange={(event) => setDraft(Number(event.target.value))}
        onPointerUp={commit}
        onKeyUp={commit}
        onBlur={commit}
        style={{ '--fill': `${((draft - RATING_MIN) / (RATING_MAX - RATING_MIN)) * 100}%` } as CSSProperties}
      />
      {detected && (
        <div className={styles.detected}>
          <span className={styles.muted}>{chesscomUsername} on Chess.com:</span>
          {TIME_CONTROLS.filter((control) => detected[control.id] !== undefined).map((control) => (
            <button
              key={control.id}
              type="button"
              className={styles.chip}
              aria-pressed={
                value.ratingSystem === 'chesscom' &&
                value.timeControl === control.id &&
                value.rating === clampRating(detected[control.id] ?? 0)
              }
              onClick={() =>
                onChange({
                  rating: clampRating(detected[control.id] ?? value.rating),
                  ratingSystem: 'chesscom',
                  timeControl: control.id,
                })
              }
            >
              {control.label} {detected[control.id]}
            </button>
          ))}
        </div>
      )}
      {detectError && <p className={styles.error}>{detectError}</p>}
      <div className={styles.fieldRow}>
        <span className={styles.fieldLabel}>Platform</span>
        <Segmented
          label="Rating platform"
          size="sm"
          options={PLATFORMS}
          value={value.ratingSystem}
          onChange={(ratingSystem) => onChange({ ratingSystem })}
        />
      </div>
      <div className={styles.fieldRow}>
        <span className={styles.fieldLabel}>Time control</span>
        <Segmented
          label="Time control"
          size="sm"
          options={TIME_CONTROLS}
          value={value.timeControl}
          onChange={(timeControl) => onChange({ timeControl })}
        />
      </div>
    </div>
  );
}

/** The detected time control to use first (the chips let the user pick another): rapid, blitz, classical, bullet. */
export function preferredTimeControl(ratings: DetectedRatings): TimeControl | undefined {
  const order: TimeControl[] = ['rapid', 'blitz', 'classical', 'bullet'];
  return order.find((control) => ratings[control] !== undefined);
}

export function clampRating(rating: number): number {
  return Math.min(RATING_MAX, Math.max(RATING_MIN, Math.round(rating)));
}
