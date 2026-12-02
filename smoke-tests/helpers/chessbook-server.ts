import { spawn, type ChildProcess } from 'node:child_process';
import { createWriteStream, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { REPO_ROOT, WEB_DIST_DIR } from './paths';

const READY_TIMEOUT_MS = 30_000;
const STOP_TIMEOUT_MS = 5_000;

/** Variables the server reads that a developer's shell may have set: none may leak into the suite. */
const SERVER_VARS = [
  'PORT',
  'HOST',
  'DATABASE_PATH',
  'WEB_DIST_DIR',
  'LICHESS_TOKEN',
  'CHESSCOM_USERNAME',
  'LICHESS_USERNAME',
  'STOCKFISH_PATH',
  'LICHESS_EXPLORER_URL',
  'LICHESS_API_URL',
  'CHESSCOM_API_URL',
];

export interface ChessbookServer {
  readonly url: string;
  readonly logFile: string;
  /** Stops the server (only its own PID) and removes its temp directory; returns its log. */
  stop(): Promise<string>;
}

/**
 * Starts the real server (`apps/server/src/main.ts` under tsx, as `pnpm start` does but without `.env.local`) on a
 * free port with a fresh SQLite file, serving the built web app, pointed at the external-services stub through
 * `serviceEnv`. Its stdout/stderr go to `logFile`.
 */
export async function startChessbookServer(options: {
  readonly serviceEnv: Record<string, string>;
  readonly logFile: string;
  readonly extraEnv?: Record<string, string>;
}): Promise<ChessbookServer> {
  const port = await freePort();
  const dir = mkdtempSync(join(tmpdir(), 'chessbook-smoke-'));
  const env: NodeJS.ProcessEnv = { ...process.env };
  for (const name of SERVER_VARS) delete env[name];
  Object.assign(env, {
    PORT: String(port),
    HOST: '127.0.0.1',
    DATABASE_PATH: join(dir, 'chessbook.sqlite'),
    WEB_DIST_DIR,
    ...options.serviceEnv,
    ...options.extraEnv,
  });

  mkdirSync(join(options.logFile, '..'), { recursive: true });
  const log = createWriteStream(options.logFile);
  const child = spawn(process.execPath, ['--import', 'tsx', 'src/main.ts'], {
    cwd: join(REPO_ROOT, 'apps/server'),
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stdout.pipe(log, { end: false });
  child.stderr.pipe(log, { end: false });
  const exited = new Promise<void>((resolve) => child.once('exit', () => resolve()));

  const url = `http://127.0.0.1:${port}`;
  const stop = async () => {
    await kill(child, exited);
    await new Promise<void>((resolve) => log.end(resolve));
    rmSync(dir, { recursive: true, force: true });
    return readFileSync(options.logFile, 'utf8');
  };
  try {
    await waitUntilReady(url, child);
  } catch (error) {
    const output = await stop().catch(() => '');
    throw new Error(`${(error as Error).message}\n--- server log ---\n${output}`);
  }
  return { url, logFile: options.logFile, stop };
}

async function waitUntilReady(url: string, child: ChildProcess): Promise<void> {
  const deadline = Date.now() + READY_TIMEOUT_MS;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`chessbook server exited with code ${child.exitCode} at startup`);
    try {
      if ((await fetch(`${url}/api/settings`)).ok) return;
    } catch {
      // not listening yet
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`chessbook server at ${url} not ready within ${READY_TIMEOUT_MS / 1000}s`);
}

async function kill(child: ChildProcess, exited: Promise<void>): Promise<void> {
  if (child.exitCode !== null || child.signalCode !== null) return;
  child.kill('SIGTERM');
  const timeout = new Promise<'timeout'>((resolve) => setTimeout(() => resolve('timeout'), STOP_TIMEOUT_MS).unref());
  if ((await Promise.race([exited, timeout])) === 'timeout') {
    child.kill('SIGKILL');
    await exited;
  }
}

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      server.close(() => resolve(port));
    });
  });
}
