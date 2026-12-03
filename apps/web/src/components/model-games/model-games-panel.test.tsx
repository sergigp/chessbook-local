import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Uci } from '@chessbook/domain/chess/uci';
import { fakeExplorerClient } from '@chessbook/server/testing/fake-explorer-client';
import { epdAfter } from '../../test-support/factories';
import { inProcessApi, parseMoves } from '../../test-support/in-process-api';
import { renderScreen } from '../../test-support/render';
import { ModelGamesPanel } from './model-games-panel';

const ENDPOINTS = ['GET /api/positions/model-games', 'GET /api/positions/model-games/:id', 'GET /api/settings'];

const LINE = parseMoves('1.e4 e5');

const CARLSEN_GAME = [
  '[White "Carlsen, Magnus"]',
  '[Black "Caruana, Fabiano"]',
  '[WhiteElo "2850"]',
  '[BlackElo "2820"]',
  '[Date "2019.06.01"]',
  '[Result "1-0"]',
  '',
  '1. e4 e5 2. Nf3 Nc6 3. Bb5 1-0',
].join('\n');

describe('ModelGamesPanel', () => {
  it('should list the master games that reached the position', async () => {
    await inProcessApi({ endpoints: ENDPOINTS, explorer: mastersExplorer() });

    renderScreen(<ModelGamesPanel line={LINE} onClose={() => undefined} />);

    const list = await screen.findByRole('list', { name: 'Model games' });
    expect(
      within(list)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['Carlsen, Magnus2850Caruana, Fabiano2820White won2019', 'Anand, VDing, LDraw']);
  });

  it('should open a game at the position and step through it', async () => {
    await inProcessApi({ endpoints: ENDPOINTS, explorer: mastersExplorer() });
    const view = renderScreen(<ModelGamesPanel line={LINE} onClose={() => undefined} />);

    await view.user.click(await screen.findByText('Carlsen, Magnus'));
    await screen.findByRole('heading', { name: 'Carlsen vs Caruana' });
    await screen.findByRole('list', { name: 'Moves' });
    const atPosition = currentMove();
    await view.user.click(screen.getByRole('button', { name: 'Next move' }));
    const afterNext = currentMove();
    await view.user.click(screen.getByRole('button', { name: 'Last move' }));
    const atEnd = currentMove();
    const nextDisabled = screen.getByRole('button', { name: 'Next move' }).hasAttribute('disabled');
    await view.user.click(screen.getByRole('button', { name: 'Back to your position' }));
    const back = currentMove();
    await view.user.click(screen.getByRole('button', { name: 'First move' }));
    const start = currentMove();

    expect({
      subtitle: screen.getByText('2019, White won').textContent,
      link: screen.getByRole('link', { name: 'Open on Lichess' }).getAttribute('href'),
      atPosition,
      afterNext,
      atEnd,
      nextDisabled,
      back,
      start,
      previousDisabled: screen.getByRole('button', { name: 'Previous move' }).hasAttribute('disabled'),
    }).toEqual({
      subtitle: '2019, White won',
      link: 'https://lichess.org/import/master/carlsen1/white',
      atPosition: 'e5',
      afterNext: 'Nf3',
      atEnd: 'Bb5',
      nextDisabled: true,
      back: 'e5',
      start: undefined,
      previousDisabled: true,
    });
  });

  it('should move through the game with the arrow keys', async () => {
    await inProcessApi({ endpoints: ENDPOINTS, explorer: mastersExplorer() });
    const view = renderScreen(<ModelGamesPanel line={LINE} onClose={() => undefined} />);
    await view.user.click(await screen.findByText('Carlsen, Magnus'));
    await screen.findByRole('list', { name: 'Moves' });

    await view.user.keyboard('{ArrowRight}');
    const right = currentMove();
    await view.user.keyboard('{End}');
    const end = currentMove();
    await view.user.keyboard('{ArrowLeft}');
    const left = currentMove();
    await view.user.keyboard('{Shift>}{ArrowLeft}{/Shift}');
    const ignored = currentMove();
    await view.user.keyboard('{Home}');

    expect({ right, end, left, ignored, home: currentMove() }).toEqual({
      right: 'Nf3',
      end: 'Bb5',
      left: 'Nc6',
      ignored: 'Nc6',
      home: undefined,
    });
  });

  it('should play a game through on its own', async () => {
    await inProcessApi({ endpoints: ENDPOINTS, explorer: mastersExplorer() });
    const view = renderScreen(<ModelGamesPanel line={LINE} onClose={() => undefined} />);
    await view.user.click(await screen.findByText('Carlsen, Magnus'));
    const play = await screen.findByRole('button', { name: 'Play through' });

    await view.user.click(play);
    const playing = screen.getByRole('button', { name: 'Pause' }).getAttribute('aria-pressed');
    await view.user.click(screen.getByRole('button', { name: 'Pause' }));

    expect({
      playing,
      paused: screen.getByRole('button', { name: 'Play through' }).getAttribute('aria-pressed'),
    }).toEqual({
      playing: 'true',
      paused: 'false',
    });
  });

  it('should go back to the list of games', async () => {
    await inProcessApi({ endpoints: ENDPOINTS, explorer: mastersExplorer() });
    const view = renderScreen(<ModelGamesPanel line={LINE} onClose={() => undefined} />);

    await view.user.click(await screen.findByText('Anand, V'));
    await view.user.click(await screen.findByRole('button', { name: 'All model games' }));
    const list = await screen.findByRole('list', { name: 'Model games' });

    expect({
      games: within(list)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
      viewer: screen.queryByRole('button', { name: 'Play through' }),
    }).toEqual({
      games: ['Carlsen, Magnus2850Caruana, Fabiano2820White won2019', 'Anand, VDing, LDraw'],
      viewer: null,
    });
  });

  it('should say when a game cannot be loaded', async () => {
    await inProcessApi({ endpoints: ENDPOINTS, explorer: mastersExplorer() });
    const view = renderScreen(<ModelGamesPanel line={LINE} onClose={() => undefined} />);

    await view.user.click(await screen.findByText('Anand, V'));

    await screen.findByText('This game could not be loaded.');
    expect(screen.getByRole('button', { name: 'Play through' }).hasAttribute('disabled')).toBe(true);
  });

  it('should say when masters never reached the position', async () => {
    await inProcessApi({ endpoints: ENDPOINTS });

    renderScreen(<ModelGamesPanel line={LINE} onClose={() => undefined} />);

    await screen.findByText('No master games here');
    expect(screen.queryByRole('list', { name: 'Model games' })).toBeNull();
  });

  it('should show the error if the games cannot be listed', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    api.failRoute('GET', '/api/positions/model-games', 503, { error: 'Lichess explorer is down' });

    renderScreen(<ModelGamesPanel line={LINE} onClose={() => undefined} />);

    await screen.findByText('Model games are unavailable');
    expect({
      reason: screen.queryByText('Lichess explorer is down') !== null,
      list: screen.queryByRole('list', { name: 'Model games' }),
    }).toEqual({ reason: true, list: null });
  });

  it('should close from its own close button unless it is inside a dialog', async () => {
    await inProcessApi({ endpoints: ENDPOINTS });
    const closed: string[] = [];
    const view = renderScreen(
      <>
        <ModelGamesPanel line={LINE} onClose={() => closed.push('panel')} />
        <ModelGamesPanel line={LINE} onClose={() => closed.push('bare')} bare />
      </>,
    );

    await view.user.click(await screen.findByRole('button', { name: 'Close model games' }));

    expect({ closed, closeButtons: screen.getAllByRole('button', { name: 'Close model games' }).length }).toEqual({
      closed: ['panel'],
      closeButtons: 1,
    });
  });
});

/** the highlighted move in the open game's move list, undefined at the start */
function currentMove(): string | undefined {
  return document.querySelector('[aria-current="step"]')?.textContent ?? undefined;
}

function mastersExplorer() {
  return fakeExplorerClient({
    masters: {
      [epdAfter('1.e4 e5')]: {
        results: { white: 2, draws: 1, black: 0 },
        moves: [],
        topGames: [
          {
            id: 'carlsen1',
            uci: Uci.parse('g1f3'),
            white: 'Carlsen, Magnus',
            black: 'Caruana, Fabiano',
            whiteRating: 2850,
            blackRating: 2820,
            year: 2019,
            winner: 'white',
          },
          { id: 'anand1', uci: Uci.parse('g1f3'), white: 'Anand, V', black: 'Ding, L' },
        ],
      },
    },
    masterGamePgns: { carlsen1: CARLSEN_GAME },
  });
}
