import { describe, expect, it } from 'vitest';
import { testDatabase } from '../shared/test-database';
import { aGame } from '../testing/game-builder';
import { createSqliteGameRepository } from './sqlite-game-repository';

describe('sqlite game repository', () => {
  it('should insert more games than fit in one statement, newest first', async () => {
    const db = await testDatabase();
    const games = createSqliteGameRepository(db);
    const many = Array.from({ length: 120 }, (_, index) =>
      aGame({ id: `lichess:g${String(index).padStart(3, '0')}`, playedAt: playedOnDay(index) }),
    );

    await games.insert(many);

    expect(await games.list()).toEqual(many.toReversed());
  });

  it('should leave a stored game unchanged when it is inserted again', async () => {
    const db = await testDatabase();
    const games = createSqliteGameRepository(db);
    await games.insert([aGame({ result: '1-0' })]);

    await games.insert([aGame({ result: '0-1' }), aGame({ id: 'lichess:game0002' })]);

    expect(await games.list()).toEqual([aGame({ id: 'lichess:game0002' }), aGame({ result: '1-0' })]);
  });

  it('should find the latest game of a player whatever the case of the username', async () => {
    const db = await testDatabase();
    const games = createSqliteGameRepository(db);
    const older = aGame({ id: 'lichess:old', playedAt: playedOnDay(1), white: 'Me' });
    const newer = aGame({ id: 'lichess:new', playedAt: playedOnDay(2), black: 'ME', white: 'rival', mySide: 'black' });
    await games.insert([older, newer, aGame({ id: 'chesscom:other', source: 'chesscom', playedAt: playedOnDay(3) })]);

    expect(await games.findLatest('lichess', 'me')).toEqual(newer);
  });
});

function playedOnDay(day: number): string {
  return new Date(Date.UTC(2026, 0, 1) + day * 86_400_000).toISOString();
}
