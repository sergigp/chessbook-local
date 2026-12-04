import { describe, expect, it } from 'vitest';
import type { Uci } from '@chessbook/domain/chess/uci';
import { routes } from './routes';

describe('routes', () => {
  it('should build a builder url with a line', () => {
    expect(routes.build('r1', ['e2e4', 'e7e5'] as Uci[])).toEqual('/repertoires/r1/build?line=e2e4,e7e5');
  });

  it('should build a practice url with options', () => {
    expect(routes.practice({ repertoireId: 'r1', all: true })).toEqual('/practice?repertoireId=r1&all=true');
  });

  it('should build the tree URL with its options', () => {
    expect([
      routes.tree(),
      routes.tree({ repertoireId: 'r1', line: ['e2e4', 'c7c5'] as Uci[] }),
      routes.tree({ repertoireId: 'r1', line: [] }),
      routes.tree({ line: ['e2e4'] as Uci[] }),
    ]).toEqual(['/tree', '/tree?repertoire=r1&line=e2e4,c7c5', '/tree?repertoire=r1', '/tree?line=e2e4']);
  });
});
