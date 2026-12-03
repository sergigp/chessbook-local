import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { fakeGameSource } from '@chessbook/server/testing/fake-game-source';
import { fakeStudyClient } from '@chessbook/server/testing/fake-study-client';
import { paths, routes } from '../routes';
import { gameDay, playedGame } from '../test-support/factories';
import { inProcessApi, type InProcessApi } from '../test-support/in-process-api';
import { renderApp, renderScreen } from '../test-support/render';
import { ImportScreen } from './import-screen';

const ENDPOINTS = [
  'GET /api/practice/overview',
  'GET /api/repertoires',
  'GET /api/settings',
  'POST /api/games/import-repertoire',
  'POST /api/games/sync',
  'POST /api/repertoires/:id/import',
];

const PATH = paths.importInto;

describe('ImportScreen', () => {
  it('should import a pasted PGN and report the moves added', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    const white = await api.seed.repertoire('white', 'Italian');
    const view = renderScreen(<ImportScreen />, { route: routes.importInto(white.id), path: PATH });

    await view.user.type(await screen.findByRole('textbox', { name: 'Or paste PGN' }), '1. e4 e5 2. Nf3 (2. Bc4) *');
    await view.user.click(screen.getByRole('button', { name: 'Import moves' }));

    await screen.findByRole('heading', { name: '4 moves added' });
    expect({
      stats: statsShown(),
      sent: api.requestsTo('POST', '/api/repertoires/:id/import').map((request) => request.body),
      exported: await exportedMoves(api, white.id),
    }).toEqual({
      stats: { 'Games read': '1', 'Moves added': '4', 'Alternatives kept': '1' },
      sent: [{ pgn: '1. e4 e5 2. Nf3 (2. Bc4) *' }],
      exported: '1. e4 e5 2. Nf3 ( 2. Bc4 ) *',
    });
  });

  it('should not import an empty PGN', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    const white = await api.seed.repertoire('white');
    const view = renderScreen(<ImportScreen />, { route: routes.importInto(white.id), path: PATH });

    await view.user.type(await screen.findByRole('textbox', { name: 'Or paste PGN' }), '   ');

    expect(screen.getByRole('button', { name: 'Import moves' }).hasAttribute('disabled')).toBe(true);
  });

  it('should import a chosen PGN file', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    const white = await api.seed.repertoire('white');
    const view = renderScreen(<ImportScreen />, { route: routes.importInto(white.id), path: PATH });

    await view.user.upload(await screen.findByLabelText('PGN file'), pgnFile('italian.pgn', '1. e4 e5 2. Nf3 *'));
    await screen.findByText('italian.pgn');
    await view.user.click(screen.getByRole('button', { name: 'Import moves' }));

    await screen.findByRole('heading', { name: '3 moves added' });
    expect({
      button: screen.queryByRole('button', { name: 'Choose another file' }),
      sent: api.requestsTo('POST', '/api/repertoires/:id/import').map((request) => request.body),
    }).toEqual({ button: null, sent: [{ pgn: '1. e4 e5 2. Nf3 *' }] });
  });

  it('should load a PGN file dropped on the page', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    const white = await api.seed.repertoire('white');
    renderScreen(<ImportScreen />, { route: routes.importInto(white.id), path: PATH });
    const dropZone = await screen.findByText('Drop a .pgn file here');

    // user-event has no file drag and drop: the drop is dispatched by hand
    fireEvent.dragOver(dropZone);
    fireEvent.drop(dropZone, { dataTransfer: { files: [pgnFile('scotch.pgn', '1. e4 e5 2. Nf3 Nc6 3. d4 *')] } });

    await screen.findByText('scotch.pgn');
    expect({
      pgn: (screen.getByRole('textbox', { name: 'Or paste PGN' }) as HTMLTextAreaElement).value,
      chooseButton: screen.getByRole('button', { name: /^Choose/ }).textContent,
    }).toEqual({ pgn: '1. e4 e5 2. Nf3 Nc6 3. d4 *', chooseButton: 'Choose another file' });
  });

  it('should explain an import that adds no new moves', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    const white = await api.seed.repertoire('white');
    await api.seed.line(white.id, '1.e4 e5 2.Nf3');
    const view = renderScreen(<ImportScreen />, { route: routes.importInto(white.id), path: PATH });

    await view.user.type(await screen.findByRole('textbox', { name: 'Or paste PGN' }), '1. e4 e5 2. Nf3 *');
    await view.user.click(screen.getByRole('button', { name: 'Import moves' }));

    await screen.findByRole('heading', { name: 'No new moves' });
    expect(screen.getByText(/already in your repertoire/).textContent).toBe(
      'Every move in this PGN is already in your repertoire.',
    );
  });

  it('should list the games and lines it had to skip', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    const white = await api.seed.repertoire('white');
    const view = renderScreen(<ImportScreen />, { route: routes.importInto(white.id), path: PATH });

    await view.user.click(await screen.findByRole('textbox', { name: 'Or paste PGN' }));
    await view.user.paste('[Event "Main"]\n\n1. e4 e5 2. Ke3 Nc6 *');
    await view.user.click(screen.getByRole('button', { name: 'Import moves' }));

    await screen.findByRole('heading', { name: '2 moves added' });
    expect({
      summary: screen.getByText('1 problem while importing').textContent,
      problems: within(screen.getByRole('list'))
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    }).toEqual({
      summary: '1 problem while importing',
      problems: ['Game 1 (Main): illegal move 2. Ke3, rest of the line skipped'],
    });
  });

  it('should fail to import a text without games', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    const white = await api.seed.repertoire('white');
    const view = renderScreen(<ImportScreen />, { route: routes.importInto(white.id), path: PATH });

    await view.user.type(await screen.findByRole('textbox', { name: 'Or paste PGN' }), 'hello world');
    await view.user.click(screen.getByRole('button', { name: 'Import moves' }));

    expect((await screen.findByRole('alert')).textContent).toBe('No game with moves found in the PGN');
    expect(await exportedMoves(api, white.id)).toBe('*');
  });

  it('should show the error if the server fails', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    const white = await api.seed.repertoire('white');
    api.failRoute('POST', '/api/repertoires/:id/import', 500, { error: 'database is locked' });
    const view = renderScreen(<ImportScreen />, { route: routes.importInto(white.id), path: PATH });

    await view.user.type(await screen.findByRole('textbox', { name: 'Or paste PGN' }), '1. e4 *');
    await view.user.click(screen.getByRole('button', { name: 'Import moves' }));

    expect((await screen.findByRole('alert')).textContent).toBe('database is locked');
  });

  it('should import a Lichess study', async () => {
    const studies = fakeStudyClient({ AbCd1234: '[Event "Study: Italian"]\n\n1. e4 e5 2. Nf3 *' });
    const api = await inProcessApi({ endpoints: ENDPOINTS, studies });
    const white = await api.seed.repertoire('white');
    const view = renderScreen(<ImportScreen />, { route: routes.importInto(white.id), path: PATH });

    await view.user.click(await screen.findByRole('radio', { name: /Lichess study/ }));
    await view.user.type(screen.getByRole('textbox', { name: 'Study URL' }), ' https://lichess.org/study/AbCd1234 ');
    await view.user.click(screen.getByRole('button', { name: 'Import study' }));

    await screen.findByRole('heading', { name: '3 moves added' });
    expect({
      sent: api.requestsTo('POST', '/api/repertoires/:id/import').map((request) => request.body),
      fetched: studies.requests,
    }).toEqual({ sent: [{ studyUrl: 'https://lichess.org/study/AbCd1234' }], fetched: ['AbCd1234'] });
  });

  it('should not import a URL that is not a Lichess study', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    const white = await api.seed.repertoire('white');
    const view = renderScreen(<ImportScreen />, { route: routes.importInto(white.id), path: PATH });

    await view.user.click(await screen.findByRole('radio', { name: /Lichess study/ }));
    await view.user.type(screen.getByRole('textbox', { name: 'Study URL' }), 'https://lichess.org/abc{Enter}');

    expect({
      disabled: screen.getByRole('button', { name: 'Import study' }).hasAttribute('disabled'),
      sent: api.requestsTo('POST', '/api/repertoires/:id/import'),
    }).toEqual({ disabled: true, sent: [] });
  });

  it('should fail to import an unknown study', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    const white = await api.seed.repertoire('white');
    const view = renderScreen(<ImportScreen />, { route: routes.importInto(white.id), path: PATH });

    await view.user.click(await screen.findByRole('radio', { name: /Lichess study/ }));
    await view.user.type(screen.getByRole('textbox', { name: 'Study URL' }), 'https://lichess.org/study/AbCd1234');
    await view.user.click(screen.getByRole('button', { name: 'Import study' }));

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Lichess study https://lichess.org/study/AbCd1234 not found',
    );
  });

  it('should explain a study Lichess did not return', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    const white = await api.seed.repertoire('white');
    api.failRoute('POST', '/api/repertoires/:id/import', 502, { error: 'fetch failed' });
    const view = renderScreen(<ImportScreen />, { route: routes.importInto(white.id), path: PATH });

    await view.user.click(await screen.findByRole('radio', { name: /Lichess study/ }));
    await view.user.type(screen.getByRole('textbox', { name: 'Study URL' }), 'https://lichess.org/study/AbCd1234');
    await view.user.click(screen.getByRole('button', { name: 'Import study' }));

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Lichess did not return this study. Check the URL and that the study is public or unlisted.',
    );
  });

  it('should ask for a username before importing from my games', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    const white = await api.seed.repertoire('white');
    const view = renderScreen(<ImportScreen />, {
      route: routes.importInto(white.id),
      path: PATH,
      routes: { '/settings': <p>Settings</p> },
    });

    await view.user.click(await screen.findByRole('radio', { name: /Your games/ }));
    await view.user.click(await screen.findByRole('link', { name: 'Open settings' }));

    expect(view.location().pathname).toBe(routes.settings());
  });

  it('should sync my games and build the repertoire from them', async () => {
    const games = [1, 2, 3].map((day) =>
      playedGame('chesscom', `g${day}`, ['e4', 'e5', 'Nf3'], { playedAt: gameDay(day) }),
    );
    const api = await inProcessApi({
      endpoints: ENDPOINTS,
      gameSources: [fakeGameSource('lichess'), fakeGameSource('chesscom', games)],
    });
    await api.seed.settings({ chesscomUsername: 'me' });
    const white = await api.seed.repertoire('white');
    const view = renderScreen(<ImportScreen />, { route: routes.importInto(white.id), path: PATH });

    await view.user.click(await screen.findByRole('radio', { name: /Your games/ }));
    await view.user.click(await screen.findByRole('radio', { name: 'Chess.com (me)' }));
    await view.user.click(screen.getByRole('button', { name: 'Import from my games' }));

    await screen.findByRole('heading', { name: '3 moves added' });
    expect({
      stats: statsShown(),
      synced: api.requestsTo('POST', '/api/games/sync').length,
      sent: api.requestsTo('POST', '/api/games/import-repertoire').map((request) => request.body),
      exported: await exportedMoves(api, white.id),
    }).toEqual({
      stats: { 'New games fetched': '3', 'Moves added': '3' },
      synced: 1,
      sent: [{ repertoireId: white.id, source: 'chesscom', minGames: 3 }],
      exported: '1. e4 e5 2. Nf3 *',
    });
  });

  it('should explain a games import below the minimum number of games', async () => {
    const api = await inProcessApi({
      endpoints: ENDPOINTS,
      gameSources: [
        fakeGameSource('lichess', [playedGame('lichess', 'g1', ['d4', 'd5'], { playedAt: gameDay(1) })]),
        fakeGameSource('chesscom'),
      ],
    });
    await api.seed.settings({ lichessUsername: 'me' });
    const white = await api.seed.repertoire('white');
    const view = renderScreen(<ImportScreen />, { route: routes.importInto(white.id), path: PATH });

    await view.user.click(await screen.findByRole('radio', { name: /Your games/ }));
    await view.user.click(await screen.findByRole('button', { name: 'Increase Minimum games' }));
    await view.user.click(screen.getByRole('button', { name: 'Import from my games' }));

    await screen.findByRole('heading', { name: 'No new moves' });
    expect({
      explanation: screen.getByText(/minimum number of games/).textContent,
      sent: api.requestsTo('POST', '/api/games/import-repertoire').map((request) => request.body),
    }).toEqual({
      explanation: 'No move reached the minimum number of games. Try a lower minimum.',
      sent: [{ repertoireId: white.id, source: 'all', minGames: 4 }],
    });
  });

  it('should go back to the repertoire, the builder or import more after an import', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    const white = await api.seed.repertoire('white');
    const view = renderScreen(<ImportScreen />, {
      route: routes.importInto(white.id),
      path: PATH,
      routes: { '/repertoires/:id': <p>Overview</p>, '/repertoires/:id/build': <p>Builder</p> },
    });
    const importOnce = async () => {
      await view.user.type(await screen.findByRole('textbox', { name: 'Or paste PGN' }), '1. e4 *');
      await view.user.click(screen.getByRole('button', { name: 'Import moves' }));
      await screen.findByRole('heading', { name: /added|No new moves/ });
    };

    await importOnce();
    await view.user.click(screen.getByRole('button', { name: 'Import more' }));
    const formBack = (screen.getByRole('textbox', { name: 'Or paste PGN' }) as HTMLTextAreaElement).value;
    await importOnce();
    await view.user.click(screen.getByRole('button', { name: 'Open the builder' }));
    const afterBuilder = view.location().pathname;

    expect({ formBack, afterBuilder }).toEqual({ formBack: '', afterBuilder: routes.build(white.id) });
  });

  it('should go back to the repertoire after an import', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    const white = await api.seed.repertoire('white');
    const view = renderScreen(<ImportScreen />, {
      route: routes.importInto(white.id),
      path: PATH,
      routes: { '/repertoires/:id': <p>Overview</p> },
    });

    await view.user.type(await screen.findByRole('textbox', { name: 'Or paste PGN' }), '1. e4 *');
    await view.user.click(screen.getByRole('button', { name: 'Import moves' }));
    await view.user.click(await screen.findByRole('button', { name: 'Back to the repertoire' }));

    expect(view.location().pathname).toBe(routes.repertoire(white.id));
  });

  it('should name the repertoire and its side in the breadcrumb and the lead', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    const black = await api.seed.repertoire('black', 'Caro-Kann');
    renderScreen(<ImportScreen />, { route: routes.importInto(black.id), path: PATH, shell: true });

    const breadcrumb = await screen.findByRole('navigation', { name: 'Breadcrumb' });
    await within(breadcrumb).findByRole('link', { name: 'Caro-Kann' });
    expect({
      crumbs: within(breadcrumb)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
      current: within(breadcrumb).getByText('Import').getAttribute('aria-current'),
      repertoireLink: within(breadcrumb).getByRole('link', { name: 'Caro-Kann' }).getAttribute('href'),
      lead: screen.getByText(/are added to/).textContent,
    }).toEqual({
      crumbs: ['Home', 'Caro-Kann', 'Import'],
      current: 'page',
      repertoireLink: routes.repertoire(black.id),
      lead: 'Moves for Black are added to Caro-Kann. Moves you already have are kept, and different choices are kept as alternatives.',
    });
  });

  it('should show the import in progress until the server answers', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    const white = await api.seed.repertoire('white');
    const release = api.delayRoute('POST', '/api/repertoires/:id/import');
    const view = renderScreen(<ImportScreen />, { route: routes.importInto(white.id), path: PATH });

    await view.user.type(await screen.findByRole('textbox', { name: 'Or paste PGN' }), '1. e4 *');
    await view.user.click(screen.getByRole('button', { name: 'Import moves' }));
    const pending = {
      button: buttonState(await screen.findByRole('button', { name: 'Importing…' })),
      sources: screen.getAllByRole('radio').map((radio) => radio.hasAttribute('disabled')),
    };
    release();
    await screen.findByRole('heading', { name: '1 move added' });

    expect(pending).toEqual({ button: { disabled: true, busy: 'true' }, sources: [true, true, true] });
  });

  it('should show each step of an import from my games while it runs', async () => {
    const games = [1, 2, 3].map((day) => playedGame('lichess', `g${day}`, ['e4', 'e5'], { playedAt: gameDay(day) }));
    const api = await inProcessApi({
      endpoints: ENDPOINTS,
      gameSources: [fakeGameSource('lichess', games), fakeGameSource('chesscom')],
    });
    await api.seed.settings({ lichessUsername: 'me' });
    const white = await api.seed.repertoire('white');
    const releaseSync = api.delayRoute('POST', '/api/games/sync');
    const releaseBuild = api.delayRoute('POST', '/api/games/import-repertoire');
    const view = renderScreen(<ImportScreen />, { route: routes.importInto(white.id), path: PATH });

    await view.user.click(await screen.findByRole('radio', { name: /Your games/ }));
    await view.user.click(await screen.findByRole('button', { name: 'Import from my games' }));
    const syncing = buttonState(await screen.findByRole('button', { name: 'Fetching your games…' }));
    releaseSync();
    const building = buttonState(await screen.findByRole('button', { name: 'Building your repertoire…' }));
    releaseBuild();
    await screen.findByRole('heading', { name: '2 moves added' });

    expect({ syncing, building }).toEqual({
      syncing: { disabled: true, busy: 'true' },
      building: { disabled: true, busy: 'true' },
    });
  });

  it('should show the imported moves on home and in the practice count once imported', async () => {
    const api = await inProcessApi({ endpoints: [...ENDPOINTS, 'GET /api/games/review'] });
    await api.seed.settings({ onboarded: true });
    const white = await api.seed.repertoire('white', 'Italian');
    await api.seed.line(white.id, '1.e4 e5 2.Nf3');
    const view = renderApp(routes.importInto(white.id));
    const nav = screen.getByRole('navigation', { name: 'Main' });
    await within(nav).findByLabelText('2 due');

    await view.user.type(await screen.findByRole('textbox', { name: 'Or paste PGN' }), '1. e4 e5 2. Nf3 Nc6 3. Bc4 *');
    await view.user.click(screen.getByRole('button', { name: 'Import moves' }));
    await screen.findByRole('heading', { name: '2 moves added' });
    const dueInNav = (await within(nav).findByLabelText('3 due')).textContent;
    await view.user.click(
      within(screen.getByRole('navigation', { name: 'Breadcrumb' })).getByRole('link', { name: 'Home' }),
    );
    const italian = await screen.findByRole('link', { name: /Italian/ });

    expect({
      dueInNav,
      saved: (await within(italian).findByText(/moves saved/)).textContent,
      due: within(italian).getByText(/due$/).textContent,
    }).toEqual({ dueInNav: '3', saved: '3 moves saved', due: '3 due' });
  });
});

function statsShown(): Record<string, string> {
  return Object.fromEntries(
    screen.getAllByRole('term').map((term) => [term.textContent ?? '', term.nextElementSibling?.textContent ?? '']),
  );
}

/** whether `button` is disabled and its `aria-busy` (undefined when not busy) */
function buttonState(button: HTMLElement): { disabled: boolean; busy: string | undefined } {
  return { disabled: button.hasAttribute('disabled'), busy: button.getAttribute('aria-busy') ?? undefined };
}

function pgnFile(name: string, pgn: string): File {
  return new File([pgn], name, { type: 'application/x-chess-pgn' });
}

/** The moves of the repertoire's PGN export, headers dropped. */
async function exportedMoves(api: InProcessApi, repertoireId: string): Promise<string> {
  const pgn = await api.read.exportPgn(repertoireId);
  return pgn
    .split('\n')
    .filter((line) => !line.startsWith('[') && line.trim() !== '')
    .join(' ')
    .trim();
}
