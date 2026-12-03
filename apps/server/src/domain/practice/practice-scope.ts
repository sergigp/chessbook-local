import type { Repertoire } from '@chessbook/domain/repertoire/repertoire';
import type { PracticeGraph } from './practice-graph';
import type { SrsCard } from './srs-card';

/** Repertoires a session practices, with their SRS cards by move id. */
export interface PracticeScope {
  readonly repertoires: readonly Repertoire[];
  readonly graphs: readonly PracticeGraph[];
  readonly cards: ReadonlyMap<string, SrsCard>;
}
