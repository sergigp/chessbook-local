import type { ModelGame } from '@chessbook/domain/explorer/model-game';

export interface ModelGamesHeading {
  readonly title: string;
  readonly subtitle: string;
}

/** The panel header: the open game ("Carlsen vs Caruana", "2019, Draw"), or the list's title. */
export function modelGamesHeading(open: ModelGame | undefined): ModelGamesHeading {
  if (!open) return { title: 'Model games', subtitle: 'Master games that reached this position' };
  return {
    title: `${shortName(open.white)} vs ${shortName(open.black)}`,
    subtitle: [open.year, resultLabel(open.result)].filter(Boolean).join(', '),
  };
}

export function resultLabel(result: ModelGame['result']): string {
  switch (result) {
    case '1-0':
      return 'White won';
    case '0-1':
      return 'Black won';
    case '1/2-1/2':
      return 'Draw';
    default: {
      const exhaustive: never = result;
      return exhaustive;
    }
  }
}

/** "Carlsen, M." → "Carlsen". */
export function shortName(name: string): string {
  return name.split(',')[0]?.trim() || name;
}
