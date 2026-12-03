import { resolve } from 'node:path';
import { z } from 'zod';
import { LICHESS_URL } from './infrastructure/repositories/lichess-cloud-eval-client';
import { LICHESS_EXPLORER_URL } from './infrastructure/repositories/lichess-explorer-client';

/** Environment variables as `process.env` holds them. */
export type ServerEnv = Readonly<Record<string, string | undefined>>;

/** Base URLs of the external HTTP services, without a trailing slash. */
export interface ServiceUrls {
  /** Lichess opening explorer (lichess + masters positions, masters PGNs) */
  readonly lichessExplorer: string;
  /** lichess.org: cloud eval, studies, user games and ratings */
  readonly lichessApi: string;
  /** Chess.com public API: games and ratings */
  readonly chesscomApi: string;
}

export interface ServerConfig {
  readonly port: number;
  readonly host: string;
  readonly databasePath: string;
  /** Built web app; served when the directory exists */
  readonly webDistDir: string;
  readonly lichessToken?: string | undefined;
  readonly chesscomUsername?: string | undefined;
  readonly lichessUsername?: string | undefined;
  readonly stockfishPath?: string | undefined;
  readonly urls: ServiceUrls;
}

export const DEFAULT_PORT = 4317;
export const DEFAULT_HOST = '127.0.0.1';
export const DEFAULT_DATABASE_PATH = resolve(import.meta.dirname, '../../../data/chessbook.sqlite');
export const DEFAULT_WEB_DIST_DIR = resolve(import.meta.dirname, '../../web/dist');
export const DEFAULT_SERVICE_URLS: ServiceUrls = {
  lichessExplorer: LICHESS_EXPLORER_URL,
  lichessApi: LICHESS_URL,
  chesscomApi: 'https://api.chess.com',
};

/** An unset and an empty variable mean the same: use the default. */
const optional = <T extends z.ZodType>(schema: T) =>
  z.preprocess((value) => (value === '' ? undefined : value), schema.optional());

const Port = z
  .string()
  .regex(/^\d+$/, 'must be a port number')
  .transform(Number)
  .pipe(z.number().max(65_535, 'must be a port number'));

const HttpUrl = z
  .url({ protocol: /^https?$/, error: 'must be an http(s) URL' })
  .transform((url) => url.replace(/\/+$/, ''));

const Env = z.object({
  PORT: optional(Port),
  HOST: optional(z.string()),
  DATABASE_PATH: optional(z.string()),
  WEB_DIST_DIR: optional(z.string()),
  LICHESS_TOKEN: optional(z.string()),
  CHESSCOM_USERNAME: optional(z.string()),
  LICHESS_USERNAME: optional(z.string()),
  STOCKFISH_PATH: optional(z.string()),
  LICHESS_EXPLORER_URL: optional(HttpUrl),
  LICHESS_API_URL: optional(HttpUrl),
  CHESSCOM_API_URL: optional(HttpUrl),
});

/** Reads the server configuration from environment variables; throws naming every invalid variable. */
export function parseServerConfig(env: ServerEnv): ServerConfig {
  const parsed = Env.safeParse(env);
  if (!parsed.success) throw new Error(`Invalid environment: ${describeIssues(parsed.error)}`);
  const vars = parsed.data;
  return {
    port: vars.PORT ?? DEFAULT_PORT,
    host: vars.HOST ?? DEFAULT_HOST,
    databasePath: vars.DATABASE_PATH ?? DEFAULT_DATABASE_PATH,
    webDistDir: vars.WEB_DIST_DIR ?? DEFAULT_WEB_DIST_DIR,
    lichessToken: vars.LICHESS_TOKEN,
    chesscomUsername: vars.CHESSCOM_USERNAME,
    lichessUsername: vars.LICHESS_USERNAME,
    stockfishPath: vars.STOCKFISH_PATH,
    urls: {
      lichessExplorer: vars.LICHESS_EXPLORER_URL ?? DEFAULT_SERVICE_URLS.lichessExplorer,
      lichessApi: vars.LICHESS_API_URL ?? DEFAULT_SERVICE_URLS.lichessApi,
      chesscomApi: vars.CHESSCOM_API_URL ?? DEFAULT_SERVICE_URLS.chesscomApi,
    },
  };
}

function describeIssues(error: z.ZodError): string {
  return error.issues.map((issue) => `${issue.path.join('.')} ${issue.message}`).join('; ');
}
