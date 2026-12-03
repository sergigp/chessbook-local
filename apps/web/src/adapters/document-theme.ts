import type { Theme } from '@chessbook/domain/settings/theme';

/** Sets `data-theme` on <html>; theme.css switches every colour token on it. */
export function applyTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
}
