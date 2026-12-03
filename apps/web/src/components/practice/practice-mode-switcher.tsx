import type { PracticeMode } from '@chessbook/domain/practice/practice-mode';
import {
  linesMode,
  PRACTICE_MODE_OPTIONS,
  practiceModeChoice,
  practiceModeFor,
  practiceModeHelp,
} from '../../lib/practice-modes';
import { PanelSection } from '../ui/panel-section';
import { Segmented } from '../ui/segmented';
import { Toggle } from '../ui/toggle';
import styles from './practice.module.css';

export interface PracticeModeSwitcherProps {
  readonly mode: PracticeMode;
  readonly onChange: (mode: PracticeMode) => void;
}

/** Individual moves vs complete lines (asked every time or once per session), with a line on how each plays. */
export function PracticeModeSwitcher({ mode, onChange }: PracticeModeSwitcherProps) {
  const choice = practiceModeChoice(mode);
  return (
    <PanelSection title="Practice mode">
      <Segmented
        label="Practice mode"
        size="sm"
        options={PRACTICE_MODE_OPTIONS}
        value={choice}
        onChange={(id) => onChange(practiceModeFor(id))}
      />
      {choice === 'lines' && (
        <Toggle
          checked={mode === 'lines-once-per-session'}
          onChange={(once) => onChange(linesMode(once))}
          label="Ask each move once per session"
          description="Moves you already got right are played for you."
        />
      )}
      <p className={styles.modeHelp}>{practiceModeHelp(mode)}</p>
    </PanelSection>
  );
}
