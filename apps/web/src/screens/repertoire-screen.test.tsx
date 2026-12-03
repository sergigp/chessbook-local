import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { START_EPD } from '@chessbook/domain/chess/epd';
import { fakeExplorerClient } from '@chessbook/server/testing/fake-explorer-client';
import { paths, routes } from '../routes';
import { epdAfter, explorerPosition } from '../test-support/factories';
import { inProcessApi, parseMoves, type InProcessApi } from '../test-support/in-process-api';
import { renderScreen } from '../test-support/render';
import { RepertoireScreen } from './repertoire-screen';

const ENDPOINTS = [
  'DELETE /api/repertoires/:id',
  'DELETE /api/repertoires/:id/autofill',
  'GET /api/practice/overview',
  'GET /api/repertoires/:id/gaps',
  'GET /api/repertoires/:id/overview',
  'GET /api/settings',
  'PATCH /api/repertoires/:id',
  'POST /api/games/import-repertoire',
  'POST /api/repertoires/:id/trim',
];

const OVERVIEW = paths.repertoire;
const SETTINGS = paths.repertoireSettings;

describe('RepertoireScreen', () => {
  it('should show an empty repertoire with a way to start building', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    const black = await api.seed.repertoire('black', 'Caro-Kann');
    renderScreen(<RepertoireScreen />, { route: routes.repertoire(black.id), path: OVERVIEW });

    expect(await screen.findByRole('heading', { name: 'Caro-Kann' })).toBeDefined();
    expect({
      subtitle: screen.getByText(/^Playing/).textContent,
      tabs: screen.getAllByRole('tab').map((tab) => `${tab.textContent}${tab.getAttribute('aria-selected')}`),
      build: screen.getByRole('link', { name: 'Start building' }).getAttribute('href'),
      practice: screen.getByText('Save some moves first, then practise them here.').textContent,
      stats: screen.getByText(/Stats appear|Calculating/).textContent,
    }).toEqual({
      subtitle: 'Playing black, no moves yet',
      tabs: ['Overviewtrue', 'Buildfalse', 'Browsefalse', 'Settingsfalse'],
      build: routes.build(black.id),
      practice: 'Save some moves first, then practise them here.',
      stats: expect.any(String) as string,
    });
  });

  it('should show coverage, mastery, stats and the biggest gaps of a repertoire', async () => {
    const explorer = fakeExplorerClient({
      lichess: {
        [START_EPD]: explorerPosition({ e2e4: 1000 }),
        [epdAfter('e4')]: explorerPosition({ e7e5: 600, c7c5: 400 }),
        [epdAfter('e4 e5')]: explorerPosition({ g1f3: 100 }),
        [epdAfter('e4 e5 Nf3')]: explorerPosition({}),
      },
    });
    const api = await inProcessApi({ endpoints: ENDPOINTS, explorer });
    const white = await api.seed.repertoire('white', 'Italian');
    await api.seed.line(white.id, '1.e4 e5 2.Nf3');
    const view = renderScreen(<RepertoireScreen />, { route: routes.repertoire(white.id), path: OVERVIEW });

    const gaps = await screen.findByRole('list', { name: 'Biggest gaps' });
    const gapLinks = within(gaps).getAllByRole('link');
    expect({
      subtitle: screen.getByText(/^Playing/).textContent,
      coverage: screen.getByRole('progressbar', { name: 'Coverage' }).getAttribute('aria-valuenow'),
      note: screen.getByText(/^Covers the positions/).textContent,
      build: screen.getByRole('link', { name: 'Continue building (2 saved)' }).getAttribute('href'),
      learn: screen.getByRole('link', { name: /^Continue learning/ }).textContent,
      learnHref: screen.getByRole('link', { name: /^Continue learning/ }).getAttribute('href'),
      stats: ['Effectiveness', 'Soundness', 'Learnability'].map((name) => screen.getByText(name).textContent),
      gaps: gapLinks.map((link) => [link.textContent, link.getAttribute('href')]),
    }).toEqual({
      subtitle: 'Playing white, 2 moves saved',
      coverage: '60',
      note: 'Covers the positions you reach in at least 1 in 150 games. Biggest gap: 1.e4 c5 (40%).',
      build: routes.build(white.id, parseMoves('1.e4 c5')),
      learn: 'Continue learning (2 due)',
      learnHref: routes.practice({ repertoireId: white.id }),
      stats: ['Effectiveness', 'Soundness', 'Learnability'],
      gaps: [['1.e4 c540%', routes.build(white.id, parseMoves('1.e4 c5'))]],
    });
    await view.user.click(screen.getByRole('button', { name: 'Autofill remaining gaps' }));
    expect(await screen.findByRole('dialog')).toBeDefined();
  });

  it('should show a load error instead of no gaps when the gaps cannot be loaded', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    const white = await api.seed.repertoire('white', 'Italian');
    await api.seed.line(white.id, '1.e4');
    api.failRoute('GET', '/api/repertoires/:id/gaps', 500, { error: 'database is locked' });

    renderScreen(<RepertoireScreen />, { route: routes.repertoire(white.id), path: OVERVIEW });

    expect(await screen.findByText('Could not load the gaps: database is locked')).toBeDefined();
    expect(screen.queryByText(/No gaps at this coverage depth|Looking for gaps/)).toBeNull();
  });

  it('should send the user home from a repertoire that does not exist', async () => {
    await inProcessApi({ endpoints: ENDPOINTS });
    const view = renderScreen(<RepertoireScreen />, {
      route: routes.repertoire('missing'),
      path: OVERVIEW,
      routes: { '/': <p>Home</p> },
    });

    await view.user.click(await screen.findByRole('button', { name: 'Back to home' }));

    expect({ shown: screen.getByText('Home').textContent, location: view.location().pathname }).toEqual({
      shown: 'Home',
      location: routes.home(),
    });
  });

  it('should open the other sections from the tabs', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    const white = await api.seed.repertoire('white', 'Italian');
    const view = renderScreen(<RepertoireScreen />, {
      route: routes.repertoire(white.id),
      path: OVERVIEW,
      routes: { '/repertoires/:id/build': <p>Builder</p>, '/repertoires/:id/browse': <p>Browse</p> },
    });
    await screen.findByRole('heading', { name: 'Italian' });

    await view.user.click(screen.getByRole('tab', { name: 'Build' }));
    const build = view.location().pathname;
    view.unmount();
    const again = renderScreen(<RepertoireScreen />, {
      route: routes.repertoire(white.id),
      path: OVERVIEW,
      routes: { '/repertoires/:id/browse': <p>Browse</p> },
    });
    await screen.findByRole('heading', { name: 'Italian' });
    await again.user.click(screen.getByRole('tab', { name: 'Browse' }));

    expect({ build, browse: again.location().pathname }).toEqual({
      build: routes.build(white.id),
      browse: routes.browse(white.id),
    });
  });

  it('should switch between the overview and settings tabs with the arrow keys', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    const white = await api.seed.repertoire('white', 'Italian');
    const view = renderScreen(<RepertoireScreen />, {
      route: routes.repertoireSettings(white.id),
      path: '/repertoires/:id/*',
    });
    await screen.findByRole('textbox', { name: 'Name' });

    screen.getByRole('tab', { name: 'Settings' }).focus();
    await view.user.keyboard('{ArrowRight}');
    const wrapped = view.location().pathname;
    await screen.findByRole('link', { name: 'Start building' });

    expect({ wrapped, focused: document.activeElement?.textContent }).toEqual({
      wrapped: routes.repertoire(white.id),
      focused: 'Overview',
    });
  });

  it('should show the repertoire in the breadcrumb of its settings', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    const white = await api.seed.repertoire('white', 'Italian');
    renderScreen(<RepertoireScreen />, { route: routes.repertoireSettings(white.id), path: SETTINGS, shell: true });

    const breadcrumb = await screen.findByRole('navigation', { name: 'Breadcrumb' });
    await within(breadcrumb).findByRole('link', { name: 'Italian' });

    expect({
      crumbs: within(breadcrumb)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
      link: within(breadcrumb).getByRole('link', { name: 'Italian' }).getAttribute('href'),
      selected: screen.getByRole('tab', { selected: true }).textContent,
    }).toEqual({ crumbs: ['Italian', 'Settings'], link: routes.repertoire(white.id), selected: 'Settings' });
  });

  it('should rename the repertoire', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    const white = await api.seed.repertoire('white', 'Italian');
    const view = renderScreen(<RepertoireScreen />, { route: routes.repertoireSettings(white.id), path: SETTINGS });
    const name = await screen.findByRole('textbox', { name: 'Name' });

    await view.user.clear(name);
    await view.user.type(name, '  Giuoco Piano {Enter}');

    expect(await screen.findByRole('heading', { name: 'Giuoco Piano' })).toBeDefined();
    expect({
      toast: screen.getByText('Saved').textContent,
      sent: api.requestsTo('PATCH', '/api/repertoires/:id').map((request) => request.body),
      saved: (await repertoireNames(api)).at(0),
    }).toEqual({ toast: 'Saved', sent: [{ name: 'Giuoco Piano' }], saved: 'Giuoco Piano' });
  });

  it('should fail to rename to an empty name', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    const white = await api.seed.repertoire('white', 'Italian');
    const view = renderScreen(<RepertoireScreen />, { route: routes.repertoireSettings(white.id), path: SETTINGS });
    const name = await screen.findByRole('textbox', { name: 'Name' });

    await view.user.clear(name);
    await view.user.type(name, '   {Enter}');

    expect({
      error: screen.getByText('Give it a name').textContent,
      sent: api.requestsTo('PATCH', '/api/repertoires/:id'),
    }).toEqual({ error: 'Give it a name', sent: [] });
  });

  it('should show the error if renaming fails', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    const white = await api.seed.repertoire('white', 'Italian');
    api.failRoute('PATCH', '/api/repertoires/:id', 500, { error: 'database is locked' });
    const view = renderScreen(<RepertoireScreen />, { route: routes.repertoireSettings(white.id), path: SETTINGS });
    const name = await screen.findByRole('textbox', { name: 'Name' });

    await view.user.type(name, ' 2{Enter}');

    expect(await screen.findByText('database is locked')).toBeDefined();
  });

  it('should override the coverage depth and go back to the global setting', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    await api.seed.settings({ coverageThreshold: 1 / 300 });
    const white = await api.seed.repertoire('white', 'Italian');
    const view = renderScreen(<RepertoireScreen />, { route: routes.repertoireSettings(white.id), path: SETTINGS });
    const depth = await screen.findByRole('radiogroup', { name: 'Coverage depth' });
    await within(depth).findByText('1 in 300 games');
    const before = within(depth).getByRole('radio', { checked: true }).textContent;

    await view.user.click(within(depth).getByRole('radio', { name: /Bulletproof/ }));
    await waitFor(() =>
      expect(within(depth).getByRole('radio', { checked: true }).textContent).toMatch(/^Bulletproof/),
    );
    await view.user.click(within(depth).getByRole('radio', { name: /Use my global setting/ }));
    await waitFor(() => expect(api.requestsTo('PATCH', '/api/repertoires/:id')).toHaveLength(2));
    await waitFor(() =>
      expect(within(depth).getByRole('radio', { checked: true }).textContent).toMatch(/^Use my global setting/),
    );

    expect({
      before,
      sent: api.requestsTo('PATCH', '/api/repertoires/:id').map((request) => request.body),
    }).toEqual({
      before: 'Use my global setting1 in 300 gamesFollows the coverage depth in Settings.',
      sent: [{ coverageThreshold: 1 / 400 }, { coverageThreshold: null }],
    });
  });

  it('should link to the import screen and the PGN export', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    const white = await api.seed.repertoire('white', 'Italian');
    renderScreen(<RepertoireScreen />, { route: routes.repertoireSettings(white.id), path: SETTINGS });

    const download = await screen.findByRole('link', { name: 'Download PGN' });
    expect({
      import: screen.getByRole('link', { name: 'Import…' }).getAttribute('href'),
      export: download.getAttribute('href'),
      download: download.hasAttribute('download'),
    }).toEqual({ import: routes.importInto(white.id), export: `/api/repertoires/${white.id}/export`, download: true });
  });

  it('should build the repertoire from my synced games', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    await api.seed.settings({ lichessUsername: 'me' });
    const white = await api.seed.repertoire('white', 'Italian');
    const view = renderScreen(<RepertoireScreen />, { route: routes.repertoireSettings(white.id), path: SETTINGS });

    await view.user.click(await screen.findByRole('button', { name: 'Import from my games' }));

    expect(await screen.findByText('No new moves: sync your games first, or you already have them all')).toBeDefined();
    expect(api.requestsTo('POST', '/api/games/import-repertoire').map((request) => request.body)).toEqual([
      { repertoireId: white.id, source: 'all', minGames: 3 },
    ]);
  });

  it('should report the moves built from my games', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    const white = await api.seed.repertoire('white', 'Italian');
    api.overrideRoute('POST', '/api/games/import-repertoire', () => Response.json({ added: 4, removed: 0 }));
    const view = renderScreen(<RepertoireScreen />, { route: routes.repertoireSettings(white.id), path: SETTINGS });

    await view.user.click(await screen.findByRole('button', { name: 'Import from my games' }));

    expect(await screen.findByText('Added 4 moves from your games')).toBeDefined();
  });

  it('should show the error if building from my games fails', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    const white = await api.seed.repertoire('white', 'Italian');
    api.failRoute('POST', '/api/games/import-repertoire', 500, { error: 'database is locked' });
    const view = renderScreen(<RepertoireScreen />, { route: routes.repertoireSettings(white.id), path: SETTINGS });

    await view.user.click(await screen.findByRole('button', { name: 'Import from my games' }));

    expect(await screen.findByText('database is locked')).toBeDefined();
  });

  it('should not offer to remove autofilled moves when there are none', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    const white = await api.seed.repertoire('white', 'Italian');
    renderScreen(<RepertoireScreen />, { route: routes.repertoireSettings(white.id), path: SETTINGS });

    const button = await screen.findByRole('button', { name: 'Remove autofilled' });
    expect({
      disabled: button.hasAttribute('disabled'),
      note: screen.getByText('No autofilled moves.').textContent,
    }).toEqual({
      disabled: true,
      note: 'No autofilled moves.',
    });
  });

  it('should remove autofilled moves after confirming', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    const white = await api.seed.repertoire('white', 'Italian');
    withAutofilledCount(api, 3);
    api.overrideRoute('DELETE', '/api/repertoires/:id/autofill', () => Response.json({ added: 0, removed: 3 }));
    const view = renderScreen(<RepertoireScreen />, { route: routes.repertoireSettings(white.id), path: SETTINGS });

    await screen.findByText('3 moves were added by autofill.');
    await view.user.click(screen.getByRole('button', { name: 'Remove autofilled' }));
    const dialog = screen.getByRole('dialog', { name: 'Remove autofilled moves?' });
    await view.user.click(within(dialog).getByRole('button', { name: 'Remove moves' }));

    expect(await screen.findByText('Removed 3 moves')).toBeDefined();
    expect({
      dialog: screen.queryByRole('dialog'),
      sent: api.requestsTo('DELETE', '/api/repertoires/:id/autofill').length,
    }).toEqual({ dialog: null, sent: 1 });
  });

  it('should tell the user when there is nothing to trim', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    const white = await api.seed.repertoire('white', 'Italian');
    const view = renderScreen(<RepertoireScreen />, { route: routes.repertoireSettings(white.id), path: SETTINGS });

    await view.user.click(await screen.findByRole('button', { name: 'Trim…' }));

    expect(await screen.findByText('Nothing to trim: every move is still needed')).toBeDefined();
    expect({
      dialog: screen.queryByRole('dialog'),
      sent: api.requestsTo('POST', '/api/repertoires/:id/trim').map((request) => request.body),
    }).toEqual({ dialog: null, sent: [{ dryRun: true }] });
  });

  it('should trim the moves a dry run found after confirming', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    const white = await api.seed.repertoire('white', 'Italian');
    api.overrideRoute('POST', '/api/repertoires/:id/trim', () => Response.json({ added: 0, removed: 5 }));
    const view = renderScreen(<RepertoireScreen />, { route: routes.repertoireSettings(white.id), path: SETTINGS });

    await view.user.click(await screen.findByRole('button', { name: 'Trim…' }));
    const dialog = await screen.findByRole('dialog', { name: 'Trim 5 moves?' });
    await view.user.click(within(dialog).getByRole('button', { name: 'Trim moves' }));

    expect(await screen.findByText('Trimmed 5 moves')).toBeDefined();
    expect(api.requestsTo('POST', '/api/repertoires/:id/trim').map((request) => request.body)).toEqual([
      { dryRun: true },
      { dryRun: false },
    ]);
  });

  it('should show the error if trimming fails', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    const white = await api.seed.repertoire('white', 'Italian');
    api.failRoute('POST', '/api/repertoires/:id/trim', 500, { error: 'explorer unavailable' });
    const view = renderScreen(<RepertoireScreen />, { route: routes.repertoireSettings(white.id), path: SETTINGS });

    await view.user.click(await screen.findByRole('button', { name: 'Trim…' }));

    expect(await screen.findByText('explorer unavailable')).toBeDefined();
  });

  it('should delete the repertoire after confirming and go home', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    const white = await api.seed.repertoire('white', 'Italian');
    await api.seed.repertoire('black', 'Caro-Kann');
    const view = renderScreen(<RepertoireScreen />, {
      route: routes.repertoireSettings(white.id),
      path: SETTINGS,
      routes: { '/': <p>Home</p> },
    });

    await view.user.click(await screen.findByRole('button', { name: 'Delete' }));
    const dialog = screen.getByRole('dialog', { name: 'Delete Italian?' });
    await view.user.click(within(dialog).getByRole('button', { name: 'Delete repertoire' }));

    expect(await screen.findByText('Deleted Italian')).toBeDefined();
    expect({ location: view.location().pathname, left: await repertoireNames(api) }).toEqual({
      location: routes.home(),
      left: ['Caro-Kann'],
    });
  });

  it('should keep the repertoire when the delete is cancelled', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    const white = await api.seed.repertoire('white', 'Italian');
    const view = renderScreen(<RepertoireScreen />, { route: routes.repertoireSettings(white.id), path: SETTINGS });

    await view.user.click(await screen.findByRole('button', { name: 'Delete' }));
    await view.user.click(screen.getByRole('button', { name: 'Cancel' }));

    expect({ dialog: screen.queryByRole('dialog'), left: await repertoireNames(api) }).toEqual({
      dialog: null,
      left: ['Italian'],
    });
  });

  it('should show the error if the delete fails', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    const white = await api.seed.repertoire('white', 'Italian');
    api.failRoute('DELETE', '/api/repertoires/:id', 500, { error: 'Database is locked' });
    const view = renderScreen(<RepertoireScreen />, { route: routes.repertoireSettings(white.id), path: SETTINGS });

    await view.user.click(await screen.findByRole('button', { name: 'Delete' }));
    await view.user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete repertoire' }));

    expect(await screen.findByText('Database is locked')).toBeDefined();
    expect(await repertoireNames(api)).toEqual(['Italian']);
  });
});

async function repertoireNames(api: InProcessApi): Promise<string[]> {
  return (await api.read.repertoires()).map((repertoire) => repertoire.name);
}

/** The real overview, reporting `count` autofilled moves (autofill needs a deep explorer setup). */
function withAutofilledCount(api: InProcessApi, count: number): void {
  api.overrideRoute('GET', '/api/repertoires/:id/overview', async (request) => {
    const response = await api.forward(request);
    return Response.json({ ...((await response.json()) as object), autofilledCount: count });
  });
}
