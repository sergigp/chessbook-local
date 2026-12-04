import type { Theme } from '@chessbook/domain/settings/theme';

/** The theme the top-bar toggle switches to. */
export function otherTheme(theme: Theme): Theme {
  return theme === 'dark' ? 'light' : 'dark';
}
