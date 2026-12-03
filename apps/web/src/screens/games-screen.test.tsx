import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { fakeExplorerClient } from '@chessbook/server/testing/fake-explorer-client';
import { failingGameSource, fakeGameSource } from '@chessbook/server/testing/fake-game-source';
import { routes } from '../routes';
import { epdAfter, explorerPosition, gameDay, playedGame } from '../test-support/factories';
import { inProcessApi, parseMoves } from '../test-support/in-process-api';
import { renderScreen } from '../test-support/render';
import { GamesScreen } from './games-screen';

const ENDPOINTS = [
  'GET /api/games/performance',
  'GET /api/games/review',
  'GET /api/positions/model-games',
  'GET /api/settings',
  'POST /api/games/sync',
];

describe('GamesScreen', () => {
  it('should ask to connect an account when no username is set', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    await api.seed.settings({ onboarded: true });
    const view = renderScreen(<GamesScreen />, { route: routes.games(), routes: { '/settings': <p>Settings</p> } });

    await screen.findByText('Connect your accounts');
    const syncButton = screen.queryByRole('button', { name: 'Sync games' });
    await view.user.click(screen.getByRole('link', { name: 'Open settings' }));

    expect({ syncButton, location: view.location().pathname }).toEqual({
      syncButton: null,
      location: routes.settings(),
    });
  });

  it('should sync my games and list the ones where I left my repertoire', async () => {
    const game = playedGame('chesscom', 'g1', ['e4', 'e5', 'Bc4', 'Nc6'], { black: 'rival', blackRating: 1650 });
    const api = await inProcessApi({
      endpoints: ENDPOINTS,
      gameSources: [fakeGameSource('lichess'), fakeGameSource('chesscom', [game])],
    });
    await api.seed.settings({ onboarded: true, chesscomUsername: 'me' });
    const white = await api.seed.repertoire('white');
    await api.seed.line(white.id, '1.e4 e5 2.Nf3');
    const view = renderScreen(<GamesScreen />, { route: routes.games() });

    await screen.findByText('No opening mistakes found');
    await view.user.click(headerSyncButton());

    const rows = await screen.findByRole('list', { name: 'Mistakes' });
    expect({
      toast: toastText(),
      subtitle: screen.getByText('me on Chess.com').textContent,
      tabs: screen.getAllByRole('tab').map((tab) => tab.textContent),
      rows: within(rows)
        .getAllByRole('listitem')
        .map((row) => row.textContent),
      played: screen.getByText('You played Bc4').textContent,
      expected: screen.getByText('Your repertoire: Nf3').textContent,
      gameLink: screen.getByRole('link', { name: 'Open the game on Chess.com' }).getAttribute('href'),
      synced: api.requestsTo('POST', '/api/games/sync').length,
    }).toEqual({
      toast: '1 new game: 1 mistake, 0 gaps',
      subtitle: 'me on Chess.com',
      tabs: ['Mistakes1', 'Gaps0', 'Performance'],
      rows: [expect.stringContaining('vs rival (1650)You played Bc4, your repertoire says Nf3Won') as string],
      played: 'You played Bc4',
      expected: 'Your repertoire: Nf3',
      gameLink: 'https://example.com/g1',
      synced: 1,
    });
  });

  it('should show the latest of several mistakes first and the selected one on the board', async () => {
    const older = playedGame('lichess', 'old', ['e4', 'e5', 'Bc4'], { black: 'alice', playedAt: gameDay(2) });
    const newer = playedGame('lichess', 'new', ['e4', 'e5', 'd4'], {
      black: 'bob',
      playedAt: gameDay(5),
      result: '0-1',
    });
    const api = await inProcessApi({
      endpoints: ENDPOINTS,
      gameSources: [fakeGameSource('lichess', [older, newer]), fakeGameSource('chesscom')],
    });
    await api.seed.settings({ onboarded: true, lichessUsername: 'me' });
    const white = await api.seed.repertoire('white');
    await api.seed.line(white.id, '1.e4 e5 2.Nf3');
    await api.seed.syncGames();
    const view = renderScreen(<GamesScreen />, { route: routes.games() });

    const rows = within(await screen.findByRole('list', { name: 'Mistakes' })).getAllByRole('listitem');
    const before = screen.getByText(/^You played [^,]+$/).textContent;
    await view.user.click(within(rows[1]!).getByRole('button'));

    expect({
      rows: rows.map((row) => within(row).getByText(/^vs /).textContent),
      results: rows.map((row) => within(row).getByText(/Won|Lost|Draw/).textContent),
      before,
      after: screen.getByText(/^You played [^,]+$/).textContent,
      gameLink: screen.getByRole('link', { name: 'Open the game on Lichess' }).getAttribute('href'),
    }).toEqual({
      rows: ['vs bob', 'vs alice'],
      results: ['Lost', 'Won'],
      before: 'You played d4',
      after: 'You played Bc4',
      gameLink: 'https://example.com/old',
    });
  });

  it('should open practice from a mistake', async () => {
    const game = playedGame('chesscom', 'g1', ['e4', 'e5', 'Bc4']);
    const api = await inProcessApi({
      endpoints: ENDPOINTS,
      gameSources: [fakeGameSource('lichess'), fakeGameSource('chesscom', [game])],
    });
    await api.seed.settings({ onboarded: true, chesscomUsername: 'me' });
    const white = await api.seed.repertoire('white');
    await api.seed.line(white.id, '1.e4 e5 2.Nf3');
    await api.seed.syncGames();
    const view = renderScreen(<GamesScreen />, { route: routes.games(), routes: { '/practice': <p>Practice</p> } });

    await screen.findByRole('list', { name: 'Mistakes' });
    await view.user.click(screen.getByRole('button', { name: 'Practice these' }));

    expect(`${view.location().pathname}${view.location().search}`).toBe(routes.practice({ all: true }));
  });

  it('should list the gaps my opponents found and open the builder to answer one', async () => {
    const explorer = fakeExplorerClient({
      lichess: { [epdAfter('e4')]: explorerPosition({ e7e5: 50, c7c5: 40, a7a5: 1 }) },
    });
    const game = playedGame('chesscom', 'g1', ['e4', 'c5', 'Nf3']);
    const api = await inProcessApi({
      endpoints: ENDPOINTS,
      explorer,
      gameSources: [fakeGameSource('lichess'), fakeGameSource('chesscom', [game])],
    });
    await api.seed.settings({ onboarded: true, chesscomUsername: 'me' });
    const white = await api.seed.repertoire('white');
    await api.seed.line(white.id, '1.e4 e5 2.Nf3');
    await api.seed.syncGames();
    const view = renderScreen(<GamesScreen />, {
      route: routes.games(),
      routes: { '/repertoires/:id/build': <p>Builder</p> },
    });

    await view.user.click(await screen.findByRole('tab', { name: /Gaps/ }));
    const rows = within(await screen.findByRole('list', { name: 'Gaps' })).getAllByRole('listitem');
    const rowText = rows.map((row) => row.textContent);
    const latest = screen.getByRole('link', { name: 'Latest game: vs rival' }).getAttribute('href');
    await view.user.click(screen.getByRole('button', { name: 'Add a response' }));

    expect({ rowText, latest, location: `${view.location().pathname}${view.location().search}` }).toEqual({
      rowText: [expect.stringMatching(/^1\. e4 c5.*1 game/) as string],
      latest: 'https://example.com/g1',
      location: routes.build(white.id, parseMoves('1.e4 c5')),
    });
  });

  it('should show my results by opening', async () => {
    const games = [
      playedGame('chesscom', 'g1', ['e4', 'e5', 'Nf3'], { playedAt: gameDay(1), result: '1-0' }),
      playedGame('chesscom', 'g2', ['e4', 'e5', 'Nf3'], { playedAt: gameDay(2), result: '0-1' }),
      playedGame('chesscom', 'g3', ['e4', 'e5', 'Nf3'], { playedAt: gameDay(3), result: '1/2-1/2' }),
      playedGame('chesscom', 'g4', ['e4', 'e5', 'Nf3'], { playedAt: gameDay(4), result: '1-0' }),
    ];
    const api = await inProcessApi({
      endpoints: ENDPOINTS,
      gameSources: [fakeGameSource('lichess'), fakeGameSource('chesscom', games)],
    });
    await api.seed.settings({ onboarded: true, chesscomUsername: 'me' });
    const white = await api.seed.repertoire('white');
    await api.seed.line(white.id, '1.e4 e5 2.Nf3');
    await api.seed.syncGames();
    const view = renderScreen(<GamesScreen />, { route: routes.games() });

    await view.user.click(await screen.findByRole('tab', { name: 'Performance' }));
    const list = await screen.findByRole('list', { name: 'Performance by opening' });
    const rows = within(list).getAllByRole('button');

    expect(
      rows.map((row) => ({
        text: row.textContent,
        results: within(row).getByRole('img', { name: /won/ }).getAttribute('aria-label'),
        selected: row.getAttribute('aria-pressed'),
      })),
    ).toEqual([
      {
        text: expect.stringMatching(/4 games1\. e4 e5 2\. Nf3.*63%$/) as string,
        results: '2 won, 1 drawn, 1 lost',
        selected: 'true',
      },
    ]);
  });

  it('should show empty gaps and performance tabs before any game is synced', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    await api.seed.settings({ onboarded: true, lichessUsername: 'me' });
    const view = renderScreen(<GamesScreen />, { route: routes.games() });

    await view.user.click(await screen.findByRole('tab', { name: /Gaps/ }));
    const gaps = await screen.findByText('No gaps found');
    await view.user.click(screen.getByRole('tab', { name: 'Performance' }));
    const performance = await screen.findByText('Not enough games yet');

    expect([gaps.textContent, performance.textContent, screen.getByText(/^Select a game/).textContent]).toEqual([
      'No gaps found',
      'Not enough games yet',
      'Select a game or line to see it on the board.',
    ]);
  });

  it('should sync from the empty mistakes list', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    await api.seed.settings({ onboarded: true, lichessUsername: 'me' });
    const view = renderScreen(<GamesScreen />, { route: routes.games() });

    await screen.findByText('No opening mistakes found');
    await view.user.click(emptyListSyncButton());

    await waitFor(() => expect(toastText()).toBe('No new games'));
    expect(api.requestsTo('POST', '/api/games/sync').map((request) => request.path)).toEqual(['/api/games/sync']);
  });

  it('should report the sources that failed during a sync', async () => {
    const api = await inProcessApi({
      endpoints: ENDPOINTS,
      gameSources: [failingGameSource('lichess'), fakeGameSource('chesscom')],
    });
    await api.seed.settings({ onboarded: true, lichessUsername: 'me' });
    const view = renderScreen(<GamesScreen />, { route: routes.games() });

    await view.user.click(await findHeaderSyncButton());

    await waitFor(() => expect(toastText()).toBe('No new games. lichess: lichess unavailable'));
  });

  it('should show the error if the sync fails', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    await api.seed.settings({ onboarded: true, lichessUsername: 'me' });
    api.failRoute('POST', '/api/games/sync', 500, { error: 'database is locked' });
    const view = renderScreen(<GamesScreen />, { route: routes.games() });

    await view.user.click(await findHeaderSyncButton());

    await waitFor(() => expect(toastText()).toBe('database is locked'));
  });

  it('should offer to open settings when the server has no username to sync', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    await api.seed.settings({ onboarded: true, lichessUsername: 'me' });
    api.failRoute('POST', '/api/games/sync', 422, { error: 'Configure a Lichess or Chess.com username first' });
    const view = renderScreen(<GamesScreen />, { route: routes.games(), routes: { '/settings': <p>Settings</p> } });

    await view.user.click(await findHeaderSyncButton());
    await screen.findByText('Add a Lichess or Chess.com username to sync your games.');
    await view.user.click(screen.getByRole('button', { name: 'Open settings' }));

    expect(view.location().pathname).toBe(routes.settings());
  });

  it('should explain that my games could not be loaded on the mistakes and gaps tabs', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    await api.seed.settings({ onboarded: true, lichessUsername: 'me' });
    api.failRoute('GET', '/api/games/review', 500, { error: 'database is locked' });
    const view = renderScreen(<GamesScreen />, { route: routes.games() });

    await screen.findByText('Could not load your games');
    const mistakes = {
      empty: screen.queryByText('No opening mistakes found'),
      message: screen.getByText('database is locked').textContent,
    };
    await view.user.click(screen.getByRole('tab', { name: /Gaps/ }));

    expect({
      mistakes,
      gapsError: screen.getByText('Could not load your games').textContent,
      gapsEmpty: screen.queryByText('No gaps found'),
    }).toEqual({
      mistakes: { empty: null, message: 'database is locked' },
      gapsError: 'Could not load your games',
      gapsEmpty: null,
    });
  });

  it('should explain that my performance could not be loaded', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    await api.seed.settings({ onboarded: true, lichessUsername: 'me' });
    api.failRoute('GET', '/api/games/performance', 500, { error: 'database is locked' });
    const view = renderScreen(<GamesScreen />, { route: routes.games() });

    await view.user.click(await screen.findByRole('tab', { name: 'Performance' }));

    await screen.findByText('Could not load your games');
    expect({
      message: screen.getByText('database is locked').textContent,
      empty: screen.queryByText('Not enough games yet'),
    }).toEqual({ message: 'database is locked', empty: null });
  });

  it('should open the model games of the selected line', async () => {
    const game = playedGame('chesscom', 'g1', ['e4', 'e5', 'Bc4']);
    const api = await inProcessApi({
      endpoints: ENDPOINTS,
      gameSources: [fakeGameSource('lichess'), fakeGameSource('chesscom', [game])],
    });
    await api.seed.settings({ onboarded: true, chesscomUsername: 'me' });
    const white = await api.seed.repertoire('white');
    await api.seed.line(white.id, '1.e4 e5 2.Nf3');
    await api.seed.syncGames();
    const view = renderScreen(<GamesScreen />, { route: routes.games() });

    await screen.findByRole('list', { name: 'Mistakes' });
    await view.user.click(screen.getByRole('button', { name: 'Model games' }));
    const dialog = await screen.findByRole('dialog', { name: 'Model games' });
    await within(dialog).findByText('No master games here');

    expect(api.requestsTo('GET', '/api/positions/model-games').map((request) => request.query)).toEqual([
      `line=${encodeURIComponent('e2e4,e7e5')}`,
    ]);
    await view.user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('should show the sync in progress until the server answers', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    await api.seed.settings({ onboarded: true, lichessUsername: 'me' });
    const release = api.delayRoute('POST', '/api/games/sync');
    const view = renderScreen(<GamesScreen />, { route: routes.games() });

    await view.user.click(await findHeaderSyncButton());
    const syncing = await screen.findByRole('button', { name: 'Syncing…' });
    const pending = { disabled: syncing.hasAttribute('disabled'), busy: syncing.getAttribute('aria-busy') };
    release();
    await waitFor(() => expect(toastText()).toBe('No new games'));

    expect({ pending, after: headerSyncButton().textContent }).toEqual({
      pending: { disabled: true, busy: 'true' },
      after: 'Sync games',
    });
  });
});

/** the panel header's button (the empty mistakes list has another one) */
function headerSyncButton(): HTMLElement {
  return screen.getAllByRole('button', { name: /Sync games|Syncing/ })[0]!;
}

async function findHeaderSyncButton(): Promise<HTMLElement> {
  return (await screen.findAllByRole('button', { name: 'Sync games' }))[0]!;
}

/** the empty mistakes list's own button, after the panel header's one */
function emptyListSyncButton(): HTMLElement {
  return screen.getAllByRole('button', { name: 'Sync games' }).at(-1)!;
}

/** the text of the toasts shown */
function toastText(): string | null {
  return screen.getByRole('status').textContent;
}
