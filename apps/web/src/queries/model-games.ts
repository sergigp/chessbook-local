import { useQuery } from '@tanstack/react-query';
import type { Uci } from '@chessbook/domain/chess/uci';
import { getModelGame, getModelGames } from '../api/positions';
import { lineKey } from '../lib/line-param';

export const modelGameKeys = {
  list: (line: string) => ['positions', 'model-games', line] as const,
  detail: (id: string) => ['positions', 'model-game', id] as const,
};

/** Master games that reached the position after `line`. */
export function useModelGames(line: readonly Uci[]) {
  return useQuery({ queryKey: modelGameKeys.list(lineKey(line)), queryFn: () => getModelGames(line) });
}

/** One master game with its PGN; a finished game never changes. */
export function useModelGame(id: string) {
  return useQuery({
    queryKey: modelGameKeys.detail(id),
    queryFn: () => getModelGame(id),
    staleTime: Number.POSITIVE_INFINITY,
  });
}
