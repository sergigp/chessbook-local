import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { inProcessApi } from './test-support/in-process-api';
import { renderApp } from './test-support/render';
import { routes } from './routes';

const ENDPOINTS = [
  'GET /api/games/performance',
  'GET /api/games/review',
  'GET /api/practice/overview',
  'GET /api/repertoires',
  'GET /api/repertoires/:id/tree',
  'GET /api/settings',
];

describe('App', () => {
  it('should send a first-time user from home to onboarding', async () => {
    await inProcessApi({ endpoints: ENDPOINTS });

    const view = renderApp(routes.home());

    await screen.findByRole('heading', { name: 'What’s your rating?' });
    expect(view.location().pathname).toBe(routes.onboarding());
  });

  it('should show the home screen of an onboarded user in the shell', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    await api.seed.settings({ onboarded: true });

    const view = renderApp(routes.home());

    await screen.findByRole('heading', { name: 'Your repertoires' });
    expect({
      location: view.location().pathname,
      home: screen.getByRole('link', { name: 'Chessbook home' }).getAttribute('href'),
    }).toEqual({ location: routes.home(), home: routes.home() });
  });

  it('should show the number of due moves next to Practice', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    await api.seed.settings({ onboarded: true });
    const white = await api.seed.repertoire('white');
    await api.seed.line(white.id, '1.e4 e5 2.Nf3 Nc6 3.Bc4');

    renderApp(routes.settings());

    const nav = screen.getByRole('navigation', { name: 'Main' });
    expect((await within(nav).findByLabelText('3 due')).textContent).toBe('3');
  });

  it('should cap the due count shown next to Practice', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    api.overrideRoute('GET', '/api/practice/overview', () =>
      Response.json({ dueCount: 120, practicedToday: 0, dailyGoal: 10, streak: 0 }),
    );

    renderApp(routes.settings());

    expect((await screen.findByLabelText('120 due')).textContent).toBe('99+');
  });

  it('should open each section from the top bar and mark it active', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    await api.seed.settings({ onboarded: true });
    const view = renderApp(routes.home());
    const nav = screen.getByRole('navigation', { name: 'Main' });

    await view.user.click(within(nav).getByRole('link', { name: 'Settings' }));
    const settings = await screen.findByRole('heading', { name: 'Settings', level: 1 });
    const active = within(nav).getByRole('link', { name: 'Settings' }).getAttribute('aria-current');
    await view.user.click(within(nav).getByRole('link', { name: 'My games' }));
    await waitFor(() => expect(view.location().pathname).toBe(routes.games()));
    await view.user.click(screen.getByRole('link', { name: 'Chessbook home' }));

    expect({ settings: settings.textContent, active, location: view.location().pathname }).toEqual({
      settings: 'Settings',
      active: 'page',
      location: routes.home(),
    });
  });

  it('should open my games from the top bar', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    await api.seed.settings({ onboarded: true });
    const view = renderApp(routes.home());
    await screen.findByRole('heading', { name: 'Your repertoires' });
    const nav = screen.getByRole('navigation', { name: 'Main' });
    expect(
      within(nav)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['Practice', 'Tree', 'My games', 'Settings']);

    await view.user.click(within(nav).getByRole('link', { name: 'My games' }));
    await waitFor(() => expect(view.location().pathname).toBe(routes.games()));
    const breadcrumb = await screen.findByRole('navigation', { name: 'Breadcrumb' });

    expect({
      active: within(nav).getByRole('link', { name: 'My games' }).getAttribute('aria-current'),
      crumbs: within(breadcrumb)
        .getAllByText(/./)
        .map((crumb) => [crumb.textContent, crumb.getAttribute('aria-current')]),
    }).toEqual({
      active: 'page',
      crumbs: [
        ['Home', null],
        ['My games', 'page'],
      ],
    });
  });

  it('should open the tree from the top bar', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    await api.seed.settings({ onboarded: true });
    const view = renderApp(routes.home());
    await screen.findByRole('heading', { name: 'Your repertoires' });
    const nav = screen.getByRole('navigation', { name: 'Main' });

    await view.user.click(within(nav).getByRole('link', { name: 'Tree' }));
    await waitFor(() => expect(view.location().pathname).toBe(routes.tree()));
    const breadcrumb = await screen.findByRole('navigation', { name: 'Breadcrumb' });

    expect({
      nav: within(nav)
        .getAllByRole('link')
        .map((link) => link.textContent),
      active: within(nav).getByRole('link', { name: 'Tree' }).getAttribute('aria-current'),
      crumbs: within(breadcrumb)
        .getAllByText(/./)
        .map((crumb) => [crumb.textContent, crumb.getAttribute('aria-current')]),
    }).toEqual({
      nav: ['Practice', 'Tree', 'My games', 'Settings'],
      active: 'page',
      crumbs: [
        ['Home', null],
        ['Tree', 'page'],
      ],
    });
  });

  it('should redirect the old browse URL to the tree', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    await api.seed.settings({ onboarded: true });
    const white = await api.seed.repertoire('white');
    await api.seed.line(white.id, '1.e4');
    const black = await api.seed.repertoire('black');
    await api.seed.line(black.id, '1.d4 d5');

    const view = renderApp(routes.browse(black.id));

    const tree = await screen.findByRole('tree', { name: 'Repertoire tree' });
    expect({
      location: `${view.location().pathname}${view.location().search}`,
      moves: within(tree)
        .getAllByRole('button')
        .map((button) => button.textContent),
    }).toEqual({ location: routes.tree({ repertoireId: black.id }), moves: ['1.d4', 'd5'] });
  });

  it('should show a screen breadcrumb in the top bar', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    await api.seed.settings({ onboarded: true });

    renderApp(routes.settings());

    const breadcrumb = await screen.findByRole('navigation', { name: 'Breadcrumb' });
    expect(within(breadcrumb).getByText('Settings').getAttribute('aria-current')).toBe('page');
  });

  it('should show the dark theme while settings load', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    const release = api.delayRoute('GET', '/api/settings');

    renderApp(routes.settings());

    const toggle = await screen.findByRole('button', { name: 'Switch to light theme' });
    expect({ theme: document.documentElement.dataset.theme, toggle: toggle.isConnected }).toEqual({
      theme: 'dark',
      toggle: true,
    });
    release();
  });

  it('should show the saved light theme', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    await api.seed.settings({ onboarded: true, theme: 'light' });

    renderApp(routes.settings());

    const toggle = await screen.findByRole('button', { name: 'Switch to dark theme' });
    expect({ theme: document.documentElement.dataset.theme, toggle: toggle.isConnected }).toEqual({
      theme: 'light',
      toggle: true,
    });
  });

  it('should switch the theme from the top bar', async () => {
    const api = await inProcessApi({ endpoints: [...ENDPOINTS, 'PATCH /api/settings'] });
    await api.seed.settings({ onboarded: true });
    const view = renderApp(routes.settings());

    await view.user.click(await screen.findByRole('button', { name: 'Switch to light theme' }));

    const toggle = await screen.findByRole('button', { name: 'Switch to dark theme' });
    await waitFor(async () => expect((await api.read.settings()).theme).toBe('light'));
    expect({
      theme: document.documentElement.dataset.theme,
      toggle: toggle.isConnected,
      sent: api.requestsTo('PATCH', '/api/settings').map((request) => request.body),
    }).toEqual({ theme: 'light', toggle: true, sent: [{ theme: 'light' }] });
  });

  it('should restore the theme if saving it fails', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    await api.seed.settings({ onboarded: true });
    api.failRoute('PATCH', '/api/settings', 500);
    const view = renderApp(routes.settings());

    await view.user.click(await screen.findByRole('button', { name: 'Switch to light theme' }));

    const toast = await screen.findByText('Server error');
    expect({
      theme: document.documentElement.dataset.theme,
      toggle: screen.getByRole('button', { name: 'Switch to light theme' }).isConnected,
      toast: toast.isConnected,
    }).toEqual({ theme: 'dark', toggle: true, toast: true });
  });

  it('should show a not found page for an unknown repertoire section', async () => {
    await inProcessApi({ endpoints: ENDPOINTS });

    renderApp('/repertoires/id-1/nope');

    await screen.findByRole('heading', { name: 'Page not found' });
    const breadcrumb = screen.getByRole('navigation', { name: 'Breadcrumb' });
    expect(within(breadcrumb).getByText('Page not found').getAttribute('aria-current')).toBe('page');
  });
});
