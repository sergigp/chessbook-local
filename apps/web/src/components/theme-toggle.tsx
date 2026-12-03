import type { Theme } from '@chessbook/domain/settings/theme';
import { Icon } from './ui/icon';
import styles from './theme-toggle.module.css';

export interface ThemeToggleProps {
  readonly theme: Theme;
  /** Called with the theme to switch to. */
  readonly onToggle: (next: Theme) => void;
}

/** Icon button (sun in dark, moon in light) named "Switch to light theme" / "Switch to dark theme". */
export function ThemeToggle({ theme, onToggle }: ThemeToggleProps) {
  return (
    <button
      type="button"
      className={styles.toggle}
      onClick={() => onToggle(theme === 'dark' ? 'light' : 'dark')}
      aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
    >
      <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
    </button>
  );
}
