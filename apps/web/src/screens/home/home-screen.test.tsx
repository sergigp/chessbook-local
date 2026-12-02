import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { fakeGameSource } from '@chessbook/server/testing/fake-game-source';
import { TEST_APP_NOW } from '@chessbook/server/testing/test-app';
import { routes } from '../../app/routes';
import { inProcessApi, type InProcessApi } from '../../testing/in-process-api';
import { renderScreen } from '../../testing/render-screen';
import { HomeScreen } from './home-screen';

describe('HomeScreen', () => {
  it('should list the repertoires with their saved moves', async () => {
    const api = await inProcessApi();
    await api.seed.settings({ onboarded: true });
    const white = await api.seed.repertoire('white', 'Italian');
    await api.seed.repertoire('black', 'Sicilian');
    await api.seed.line(white.id, '1.e4 e5 2.Nf3 Nc6 3.Bc4');

    renderScreen(<HomeScreen />);

    const italian = await screen.findByRole('link', { name: /Italian/ });
    const sicilian = screen.getByRole('link', { name: /Sicilian/ });
    expect({
      italian: within(italian).getByText(/saved|Not started/).textContent,
      sicilian: within(sicilian).getByText(/saved|Not started/).textContent,
    }).toEqual({ italian: '3 moves saved', sicilian: 'Not started' });
  });

  it('should create a repertoire and open it in the builder', async () => {
    const api = await inProcessApi();
    await api.seed.settings({ onboarded: true });
    const view = renderScreen(<HomeScreen />, { routes: { '/repertoires/:id/build': <p>Builder</p> } });

    await view.user.click(await screen.findByRole('button', { name: 'Add a repertoire' }));
    await view.user.type(screen.getByPlaceholderText('Sicilian Najdorf'), 'Caro-Kann');
    await view.user.click(screen.getByRole('button', { name: 'Create and start building' }));

    expect(await screen.findByText('Builder')).toBeDefined();
    expect({
      location: view.location().pathname,
      sent: api.requestsTo('POST', '/api/repertoires').map((request) => request.body),
    }).toEqual({ location: routes.build('id-1'), sent: [{ name: 'Caro-Kann', side: 'white' }] });
  });

  it('should send first-time users to onboarding', async () => {
    await inProcessApi();
    const view = renderScreen(<HomeScreen />, { routes: { '/onboarding': <p>Onboarding</p> } });

    expect(await screen.findByText('Onboarding')).toBeDefined();
    expect(view.location().pathname).toBe(routes.onboarding());
  });
  it('should invite a user without moves to build their first lines', async () => {
    const api = await inProcessApi();
    await api.seed.settings({ onboarded: true });

    renderScreen(<HomeScreen />);

    const hero = screen.getByRole('region', { name: 'Daily practice' });
    expect(await within(hero).findByRole('heading', { name: 'Build your first lines' })).toBeDefined();
    expect({
      detail: within(hero).getByText(/^Add moves/).textContent,
      links: within(hero).queryAllByRole('link'),
      goal: ringOf(hero),
    }).toEqual({
      detail: 'Add moves to a repertoire and they will show up here for practice.',
      links: [],
      goal: { now: '0', max: '10', caption: 'Daily goal' },
    });
  });

  it('should show the moves due today with a link to practise them', async () => {
    const api = await inProcessApi();
    await api.seed.settings({ onboarded: true, dailyGoal: 20 });
    const white = await api.seed.repertoire('white', 'Italian');
    await api.seed.line(white.id, '1.e4 e5 2.Nf3 Nc6 3.Bc4');
    const view = renderScreen(<HomeScreen />, { routes: { '/practice': <p>Practice</p> } });

    const hero = screen.getByRole('region', { name: 'Daily practice' });
    await within(hero).findByRole('heading', { name: '3 moves to practice' });
    const card = screen.getByRole('link', { name: /Italian/ });
    const shown = { goal: ringOf(hero), badge: within(card).getByText('3 due').textContent };
    await view.user.click(within(hero).getByRole('link', { name: 'Practice 3 due moves' }));

    expect({ ...shown, location: view.location().pathname }).toEqual({
      goal: { now: '0', max: '20', caption: 'Daily goal' },
      badge: '3 due',
      location: routes.practice(),
    });
  });

  it('should show a reached goal, the streak and the next review when all is caught up', async () => {
    const api = await inProcessApi();
    await api.seed.settings({ onboarded: true });
    const white = await api.seed.repertoire('white', 'Italian');
    await api.seed.line(white.id, '1.e4');
    const inTwoDays = new Date(new Date(TEST_APP_NOW).getTime() + 2 * 86_400_000).toISOString();
    api.overrideRoute('GET', '/api/practice/overview', () =>
      Response.json({ dueCount: 0, practicedToday: 12, dailyGoal: 10, streak: 4, nextDueAt: inTwoDays }),
    );
    const view = renderScreen(<HomeScreen />, { routes: { '/practice': <p>Practice</p> } });

    const hero = screen.getByRole('region', { name: 'Daily practice' });
    await within(hero).findByRole('heading', { name: 'All caught up' });
    const shown = {
      detail: within(hero).getByText(/review due/).textContent,
      goal: ringOf(hero),
      streak: within(hero).getByText(/day streak/).textContent,
    };
    await view.user.click(within(hero).getByRole('link', { name: 'Practice anyway' }));

    expect({ ...shown, location: `${view.location().pathname}${view.location().search}` }).toEqual({
      detail: expect.stringMatching(/^Next review due in \d+ (days|hours)\.$/) as string,
      goal: { now: '10', max: '10', caption: 'Goal reached' },
      streak: '4 day streak',
      location: routes.practice({ all: true }),
    });
  });

  it('should count the games where I left my repertoire', async () => {
    const game = {
      id: 'chesscom:g1',
      source: 'chesscom' as const,
      url: 'https://example.com/g1',
      playedAt: '2026-11-20T10:00:00.000Z',
      white: 'me',
      black: 'rival',
      result: '1-0' as const,
      timeClass: 'rapid',
      pgn: '[White "me"]\n[Black "rival"]\n\n1. e4 e5 2. Bc4 *\n',
    };
    const api = await inProcessApi({ gameSources: [fakeGameSource('lichess'), fakeGameSource('chesscom', [game])] });
    await api.seed.settings({ onboarded: true, chesscomUsername: 'me' });
    const white = await api.seed.repertoire('white');
    await api.seed.line(white.id, '1.e4 e5 2.Nf3');
    await syncGames(api);

    renderScreen(<HomeScreen />);

    const card = screen.getByRole('link', { name: /Correct your opening mistakes/ });
    expect(await within(card).findByText('1 game where you left your repertoire too early.')).toBeDefined();
    expect({ badge: within(card).getByText('1').textContent, href: card.getAttribute('href') }).toEqual({
      badge: '1',
      href: routes.games(),
    });
  });

  it('should say when synced games have no mistakes', async () => {
    const api = await inProcessApi();
    await api.seed.settings({ onboarded: true });

    renderScreen(<HomeScreen />);

    expect(await screen.findByText('No mistakes found in your synced games. Sync again after you play.')).toBeDefined();
  });

  it('should invite to sync when the mistakes cannot be loaded', async () => {
    const api = await inProcessApi();
    await api.seed.settings({ onboarded: true });
    api.failRoute('GET', '/api/games/review', 500);

    renderScreen(<HomeScreen />);

    await waitFor(() => expect(api.requestsTo('GET', '/api/games/review')).toHaveLength(1));
    expect(
      await screen.findByText('Sync your Lichess and Chess.com games to see where you left your repertoire.'),
    ).toBeDefined();
  });

  it('should create a black repertoire by pressing Enter', async () => {
    const api = await inProcessApi();
    await api.seed.settings({ onboarded: true });
    const view = renderScreen(<HomeScreen />, { routes: { '/repertoires/:id/build': <p>Builder</p> } });

    await view.user.click(await screen.findByRole('button', { name: 'Add a repertoire' }));
    await view.user.click(screen.getByRole('radio', { name: 'Black' }));
    await view.user.type(screen.getByPlaceholderText('Sicilian Najdorf'), '  Caro-Kann  {Enter}');

    expect(await screen.findByText('Builder')).toBeDefined();
    expect(api.requestsTo('POST', '/api/repertoires').map((request) => request.body)).toEqual([
      { name: 'Caro-Kann', side: 'black' },
    ]);
  });

  it('should not create a repertoire without a name', async () => {
    const api = await inProcessApi();
    await api.seed.settings({ onboarded: true });
    const view = renderScreen(<HomeScreen />);

    await view.user.click(await screen.findByRole('button', { name: 'Add a repertoire' }));
    await view.user.type(screen.getByPlaceholderText('Sicilian Najdorf'), '   {Enter}');

    expect({
      disabled: screen.getByRole('button', { name: 'Create and start building' }).hasAttribute('disabled'),
      sent: api.requestsTo('POST', '/api/repertoires'),
    }).toEqual({ disabled: true, sent: [] });
  });

  it('should close the add dialog without creating anything', async () => {
    const api = await inProcessApi();
    await api.seed.settings({ onboarded: true });
    const view = renderScreen(<HomeScreen />);

    await view.user.click(await screen.findByRole('button', { name: 'Add a repertoire' }));
    await view.user.click(screen.getByRole('button', { name: 'Cancel' }));
    const afterCancel = screen.queryByRole('dialog');
    await view.user.click(screen.getByRole('button', { name: 'Add a repertoire' }));
    await view.user.keyboard('{Escape}');
    const afterEscape = screen.queryByRole('dialog');
    await view.user.click(screen.getByRole('button', { name: 'Add a repertoire' }));
    await view.user.click(screen.getByRole('button', { name: 'Close' }));

    expect({
      afterCancel,
      afterEscape,
      afterClose: screen.queryByRole('dialog'),
      sent: api.requestsTo('POST', '/api/repertoires'),
    }).toEqual({ afterCancel: null, afterEscape: null, afterClose: null, sent: [] });
  });

  it('should show the error and keep the dialog open if creating fails', async () => {
    const api = await inProcessApi();
    await api.seed.settings({ onboarded: true });
    api.failRoute('POST', '/api/repertoires', 500, { error: 'database is locked' });
    const view = renderScreen(<HomeScreen />);

    await view.user.click(await screen.findByRole('button', { name: 'Add a repertoire' }));
    await view.user.type(screen.getByPlaceholderText('Sicilian Najdorf'), 'Caro-Kann');
    await view.user.click(screen.getByRole('button', { name: 'Create and start building' }));

    expect(await screen.findByText('database is locked')).toBeDefined();
    expect(screen.getByRole('dialog', { name: 'Add a repertoire' })).toBeDefined();
  });

  it('should show the coverage of each started repertoire', async () => {
    const api = await inProcessApi();
    await api.seed.settings({ onboarded: true });
    const white = await api.seed.repertoire('white', 'Italian');
    await api.seed.line(white.id, '1.e4');
    await api.seed.repertoire('black', 'Sicilian');
    api.overrideRoute('GET', '/api/repertoires', async (request) => {
      const response = await api.server.app.request(request.path);
      const list = (await response.json()) as { name: string }[];
      return Response.json(list.map((item) => (item.name === 'Italian' ? { ...item, coverage: 0.42 } : item)));
    });

    renderScreen(<HomeScreen />);

    const italian = await screen.findByRole('link', { name: /Italian/ });
    const sicilian = screen.getByRole('link', { name: /Sicilian/ });
    await within(italian).findByText('42%');
    expect({
      italian: within(italian).getByRole('progressbar', { name: 'Complete' }).getAttribute('aria-valuenow'),
      sicilian: within(sicilian).getByRole('progressbar', { name: 'Complete' }).getAttribute('aria-valuenow'),
      href: italian.getAttribute('href'),
    }).toEqual({ italian: '42', sicilian: '0', href: routes.repertoire(white.id) });
  });
});

function ringOf(container: HTMLElement): { now: string | null; max: string | null; caption: string | null } {
  const ring = within(container).getByRole('meter', { name: 'Daily goal' });
  return {
    now: ring.getAttribute('aria-valuenow'),
    max: ring.getAttribute('aria-valuemax'),
    caption: within(ring).getByText(/Daily goal|Goal reached/).textContent,
  };
}

async function syncGames(api: InProcessApi): Promise<void> {
  const response = await api.server.app.request('/api/games/sync', { method: 'POST' });
  if (!response.ok) throw new Error(`sync failed: ${response.status}`);
}
