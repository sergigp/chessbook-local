import type { Theme } from '@chessbook/domain/settings/theme';
import { otherTheme } from '../lib/other-theme';
import { Icon, type IconName } from './ui/icon';
import styles from './theme-toggle.module.css';

export interface ThemeToggleProps {
  readonly theme: Theme;
  /** Called with the theme to switch to. */
  readonly onToggle: (next: Theme) => void;
}

/** Icon button (sun in dark, moon in light) named "Switch to light theme" / "Switch to dark theme". */
export function ThemeToggle({ theme, onToggle }: ThemeToggleProps) {
  const next = otherTheme(theme);
  return (
    <button
      type="button"
      className={styles.toggle}
      aria-label={`Switch to ${next} theme`}
      onClick={() => onToggle(next)}
    >
      <Icon name={ICONS[theme]} />
    </button>
  );
}

/** The icon shows the current theme. */
const ICONS: Record<Theme, IconName> = { dark: 'sun', light: 'moon' };
