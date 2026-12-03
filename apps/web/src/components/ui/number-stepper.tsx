import type { ReactNode } from 'react';
import { Icon } from './icon';
import styles from './number-stepper.module.css';

export interface NumberStepperProps {
  readonly value: number;
  readonly onChange: (value: number) => void;
  readonly min?: number;
  readonly max?: number;
  /** disables the + button (e.g. no points left in the allocator) */
  readonly canIncrement?: boolean;
  readonly label?: ReactNode;
  /** muted line under the label ("more wins") */
  readonly description?: ReactNode;
  /** draw the value as pips out of `max` instead of a number (allocator style) */
  readonly pips?: boolean;
}

/**
 * − value + control. With `pips`, shows filled dots out of `max` (the 6-point autofill allocator).
 *
 * @example <NumberStepper label="Effectiveness" description="More wins" value={weights.e} min={0} max={6}
 *            pips canIncrement={pointsLeft > 0} onChange={(e) => setWeights({ ...weights, e })} />
 */
export function NumberStepper({
  value,
  onChange,
  min = 0,
  max = Number.POSITIVE_INFINITY,
  canIncrement = true,
  label,
  description,
  pips,
}: NumberStepperProps) {
  const name = typeof label === 'string' ? label : 'value';
  return (
    <div className={styles.row}>
      {label && (
        <span className={styles.text}>
          <span className={styles.label}>{label}</span>
          {description && <span className={styles.description}>{description}</span>}
        </span>
      )}
      <div className={styles.control}>
        <button
          type="button"
          className={styles.step}
          onClick={() => onChange(Math.max(min, value - 1))}
          disabled={value <= min}
          aria-label={`Decrease ${name}`}
        >
          <Icon name="minus" size={14} />
        </button>
        {pips && Number.isFinite(max) ? (
          <span className={styles.pips} role="meter" aria-valuenow={value} aria-valuemin={min} aria-valuemax={max}>
            {Array.from({ length: max }, (_, index) => (
              <span key={index} className={index < value ? styles.pipOn : styles.pip} />
            ))}
          </span>
        ) : (
          <output className={styles.value} aria-live="polite">
            {value}
          </output>
        )}
        <button
          type="button"
          className={styles.step}
          onClick={() => onChange(Math.min(max, value + 1))}
          disabled={value >= max || !canIncrement}
          aria-label={`Increase ${name}`}
        >
          <Icon name="plus" size={14} />
        </button>
      </div>
    </div>
  );
}
