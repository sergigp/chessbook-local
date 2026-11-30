import { Link, Outlet } from 'react-router';
import { routes } from './routes';
import styles from './app-layout.module.css';

/** TODO(A5): polish. Top bar + routed content. */
export function AppLayout() {
  return (
    <div className={styles.shell}>
      <header className={styles.topBar}>
        <Link to={routes.home()} className={styles.logo}>
          Chessbook <span>local</span>
        </Link>
        <nav className={styles.nav}>
          <Link to={routes.practice()}>Practice</Link>
          <Link to={routes.games()}>Games</Link>
          <Link to={routes.settings()}>Settings</Link>
        </nav>
      </header>
      <main className={styles.main}>
        <Outlet />
      </main>
    </div>
  );
}
