import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { REPO_ROOT, WEB_DIR, WEB_DIST_DIR } from './helpers/paths';

/** What the web build is made from: a newer file here means `apps/web/dist` is stale. */
const BUILD_INPUTS = [
  join(WEB_DIR, 'src'),
  join(WEB_DIR, 'index.html'),
  join(WEB_DIR, 'vite.config.ts'),
  join(WEB_DIR, 'package.json'),
  join(REPO_ROOT, 'packages/domain/src'),
];

/** Builds the web app once per run when `apps/web/dist` is missing or older than its sources. */
export default function globalSetup(): void {
  const built = join(WEB_DIST_DIR, 'index.html');
  if (existsSync(built) && newestMtime(BUILD_INPUTS) <= statSync(built).mtimeMs) return;
  console.log('smoke-tests: building the web app (apps/web/dist missing or stale)');
  execFileSync('corepack', ['pnpm', '--filter', '@chessbook/web', 'build'], { cwd: REPO_ROOT, stdio: 'inherit' });
}

function newestMtime(paths: readonly string[]): number {
  let newest = 0;
  for (const path of paths) {
    if (!existsSync(path)) continue;
    const stat = statSync(path);
    if (stat.isDirectory()) {
      const children = readdirSync(path).map((name) => join(path, name));
      newest = Math.max(newest, newestMtime(children));
    } else {
      newest = Math.max(newest, stat.mtimeMs);
    }
  }
  return newest;
}
