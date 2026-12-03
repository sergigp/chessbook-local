import { START_EPD, type Epd } from '@chessbook/domain/chess/epd';
import type { Note } from '@chessbook/domain/repertoire/note';
import type { RepertoireMove } from '@chessbook/domain/repertoire/repertoire-move';
import { ChildNode, makePgn, Node, type PgnNodeData } from 'chessops/pgn';

export interface RepertoirePgnInput {
  readonly name: string;
  /** Moves in creation order: the first move at a position is its main line. */
  readonly moves: readonly RepertoireMove[];
  readonly notes: readonly Note[];
}

/**
 * Writes a repertoire as one PGN game: depth first from the starting position over enabled moves, the first created
 * move of a position as main line and the others as variations, notes as comments after their move. A position
 * reached again (transposition) gets its move but its continuations are only written the first time.
 */
export function repertoirePgn(input: RepertoirePgnInput): string {
  const movesByEpd = groupByEpd(input.moves.filter((move) => !move.disabled));
  const notes = new Map(input.notes.map((note) => [noteKey(note.epd, note.uci), note.text]));
  const expanded = new Set<Epd>([START_EPD]);
  const build = (epd: Epd): ChildNode<PgnNodeData>[] =>
    (movesByEpd.get(epd) ?? []).map((move) => {
      const note = notes.get(noteKey(move.epd, move.uci));
      const data = { san: move.san, ...(note ? { comments: [note] } : {}) };
      const firstVisit = !expanded.has(move.epdAfter);
      expanded.add(move.epdAfter);
      return withChildren(new ChildNode<PgnNodeData>(data), firstVisit ? build(move.epdAfter) : []);
    });
  const root = withChildren(new Node<PgnNodeData>(), build(START_EPD));
  const headers = new Map([
    ['Event', input.name],
    ['Result', '*'],
  ]);
  return makePgn({ headers, moves: root });
}

function withChildren<N extends Node<PgnNodeData>>(node: N, children: ChildNode<PgnNodeData>[]): N {
  return Object.assign(node, { children });
}

function groupByEpd(moves: readonly RepertoireMove[]): Map<Epd, RepertoireMove[]> {
  return moves.reduce(
    (groups, move) => groups.set(move.epd, [...(groups.get(move.epd) ?? []), move]),
    new Map<Epd, RepertoireMove[]>(),
  );
}

function noteKey(epd: Epd, uci: string): string {
  return `${epd} ${uci}`;
}
