import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router';
import type { Theme } from '@chessbook/domain/settings/theme';
import { useToast } from '../hooks/use-toast';
import { applyTheme } from '../adapters/document-theme';
import { setSoundEnabled } from '../adapters/sounds';
import { BreadcrumbSlot } from './breadcrumb-slot';
import { ThemeToggle } from './theme-toggle';
import { usePracticeOverview } from '../queries/practice';
import { routes } from '../routes';
import { useSettings, useUpdateSettings } from '../queries/settings';
import styles from './app-layout.module.css';

/**
 * App shell: top bar (logo, breadcrumb slot filled by `<Breadcrumb>`, Practice / Tree / My games / Settings with the due
 * count) and the routed screen below, filling the rest of the viewport.
 */
export function AppLayout() {
  const [breadcrumbSlot, setBreadcrumbSlot] = useState<HTMLElement | null>(null);
  const { settings } = useSettings();
  const update = useUpdateSettings();
  const toast = useToast();
  const switchTheme = (theme: Theme) =>
    update.mutate({ theme }, { onError: (error) => toast.show(error.message, { tone: 'danger' }) });
  const overview = usePracticeOverview();
  const due = overview.data?.dueCount ?? 0;

  useEffect(() => setSoundEnabled(settings.sound), [settings.sound]);
  useEffect(() => applyTheme(settings.theme), [settings.theme]);

  return (
    <div className={styles.shell}>
      <header className={styles.topBar}>
        <Link to={routes.home()} className={styles.logo} aria-label="Chessbook home">
          <LogoMark />
          <span className={styles.wordmark}>
            chessbook<span className={styles.local}>local</span>
          </span>
        </Link>
        <div ref={setBreadcrumbSlot} className={styles.breadcrumbSlot} />
        <nav className={styles.nav} aria-label="Main">
          <NavLink to={routes.practice()} className={navClass}>
            Practice
            {due > 0 && (
              <span className={styles.due} aria-label={`${due} due`}>
                {due > 99 ? '99+' : due}
              </span>
            )}
          </NavLink>
          <NavLink to={routes.tree()} className={navClass}>
            Tree
          </NavLink>
          <NavLink to={routes.games()} className={navClass}>
            My games
          </NavLink>
          <NavLink to={routes.settings()} className={navClass}>
            Settings
          </NavLink>
        </nav>
        <ThemeToggle theme={settings.theme} onToggle={switchTheme} />
      </header>
      <main className={styles.main}>
        <BreadcrumbSlot.Provider value={breadcrumbSlot}>
          <Outlet />
        </BreadcrumbSlot.Provider>
      </main>
    </div>
  );
}

function navClass({ isActive }: { isActive: boolean }): string {
  return `${styles.navLink} ${isActive ? styles.active : ''}`;
}

/** An open book whose pages form a 2×2 board corner. */
function LogoMark() {
  return (
    <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden className={styles.mark}>
      <rect width="26" height="26" rx="6" fill="var(--accent)" />
      <path d="M5 8.2c2.6-1 5.2-.9 8 .6v11.4c-2.8-1.5-5.4-1.6-8-.6z" fill="var(--accent-contrast)" opacity="0.92" />
      <path d="M21 8.2c-2.6-1-5.2-.9-8 .6v11.4c2.8-1.5 5.4-1.6 8-.6z" fill="var(--accent-contrast)" opacity="0.55" />
      <path d="M7 10.4l2.5-.3v2.6L7 13zM9.5 12.7l2.5.2v2.7l-2.5-.3z" fill="var(--accent)" />
    </svg>
  );
}
