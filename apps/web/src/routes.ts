import type { Line } from '@chessbook/domain/chess/line';

/** The route patterns of the route table; a screen reads its params by these names. */
export const paths = {
  home: '/',
  onboarding: '/onboarding',
  repertoire: '/repertoires/:id',
  build: '/repertoires/:id/build',
  browse: '/repertoires/:id/browse',
  repertoireSettings: '/repertoires/:id/settings',
  importInto: '/repertoires/:id/import',
  practice: '/practice',
  tree: '/tree',
  games: '/games',
  settings: '/settings',
  boardDemo: '/dev/board',
} as const;

/** Options of a practice session in its URL. */
export interface PracticeOptions {
  readonly repertoireId?: string | undefined;
  readonly mode?: string | undefined;
  readonly all?: boolean | undefined;
}

/** Repertoire and selected move of the tree screen in its URL. */
export interface TreeOptions {
  readonly repertoireId?: string | undefined;
  readonly line?: Line | undefined;
}

/** Every URL in the app is built here. */
export const routes = {
  home: () => paths.home,
  onboarding: () => paths.onboarding,
  repertoire: (id: string) => withId(paths.repertoire, id),
  build: (id: string, line: Line = []) => `${withId(paths.build, id)}${line.length ? `?line=${line.join(',')}` : ''}`,
  browse: (id: string) => withId(paths.browse, id),
  repertoireSettings: (id: string) => withId(paths.repertoireSettings, id),
  importInto: (id: string) => withId(paths.importInto, id),
  practice: (options: PracticeOptions = {}) => {
    const params = new URLSearchParams(
      Object.entries(options).flatMap(([key, value]) => (value === undefined ? [] : [[key, String(value)]])),
    ).toString();
    return `${paths.practice}${params ? `?${params}` : ''}`;
  },
  /** `/tree?repertoire=r1&line=e2e4,c7c5`, unset options omitted */
  tree: ({ repertoireId, line = [] }: TreeOptions = {}) => {
    const params = [
      ...(repertoireId === undefined ? [] : [`repertoire=${encodeURIComponent(repertoireId)}`]),
      ...(line.length ? [`line=${line.join(',')}`] : []),
    ].join('&');
    return `${paths.tree}${params ? `?${params}` : ''}`;
  },
  games: () => paths.games,
  settings: () => paths.settings,
  boardDemo: () => paths.boardDemo,
};

function withId(pattern: string, id: string): string {
  return pattern.replace(':id', encodeURIComponent(id));
}
