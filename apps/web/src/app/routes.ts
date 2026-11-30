import type { Line } from '@chessbook/domain/chess/line';

/** Every URL in the app is built here. */
export const routes = {
  home: () => '/',
  onboarding: () => '/onboarding',
  repertoire: (id: string) => `/repertoires/${id}`,
  build: (id: string, line: Line = []) => `/repertoires/${id}/build${line.length ? `?line=${line.join(',')}` : ''}`,
  browse: (id: string) => `/repertoires/${id}/browse`,
  repertoireSettings: (id: string) => `/repertoires/${id}/settings`,
  importInto: (id: string) => `/repertoires/${id}/import`,
  practice: (options: { repertoireId?: string; mode?: string; all?: boolean } = {}) => {
    const params = new URLSearchParams(
      Object.entries(options).flatMap(([key, value]) => (value === undefined ? [] : [[key, String(value)]])),
    ).toString();
    return `/practice${params ? `?${params}` : ''}`;
  },
  games: () => '/games',
  settings: () => '/settings',
  boardDemo: () => '/dev/board',
};
