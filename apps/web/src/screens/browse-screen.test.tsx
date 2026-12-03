import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { paths, routes } from '../routes';
import { inProcessApi, parseMoves } from '../test-support/in-process-api';
import { renderScreen } from '../test-support/render';
import { BrowseScreen } from './browse-screen';

const ENDPOINTS = ['GET /api/repertoires/:id/overview', 'GET /api/repertoires/:id/tree'];

describe('BrowseScreen', () => {
  it('should say the repertoire could not be loaded instead of showing it empty', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    const white = await api.seed.repertoire('white');
    api.failRoute('GET', '/api/repertoires/:id/tree', 500, { error: 'database is locked' });

    renderScreen(<BrowseScreen />, { route: routes.browse(white.id), path: paths.browse });

    await screen.findByText('Could not load this repertoire');
    expect({
      empty: screen.queryByText('Nothing saved yet'),
      retry: screen.queryByRole('button', { name: 'Try again' }) !== null,
    }).toEqual({ empty: null, retry: true });
  });

  it('should invite to start building an empty repertoire', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    const white = await api.seed.repertoire('white', 'Italian');
    const view = renderScreen(<BrowseScreen />, {
      route: routes.browse(white.id),
      path: paths.browse,
      routes: { [paths.build]: <p>Builder</p> },
    });

    await screen.findByText('Nothing saved yet');
    await view.user.click(screen.getByRole('button', { name: 'Start building' }));
    expect(view.location().pathname).toBe(routes.build(white.id));
  });

  it('should show the saved lines as a tree whose moves open the builder', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    const white = await api.seed.repertoire('white', 'Italian');
    await api.seed.line(white.id, '1.e4 e5 2.Nf3');
    await api.seed.line(white.id, '1.e4 c5 2.Nc3');
    const view = renderScreen(<BrowseScreen />, {
      route: routes.browse(white.id),
      path: paths.browse,
      routes: { [paths.build]: <p>Builder</p> },
    });

    const tree = await screen.findByRole('tree', { name: 'Repertoire tree' });
    const rows = within(tree)
      .getAllByRole('treeitem')
      .map((item) => within(item).getAllByRole('link')[0]?.textContent);
    await screen.findByRole('heading', { name: 'Browse Italian' });
    const title = screen.getByRole('heading', { level: 1 }).textContent;
    await view.user.click(within(tree).getByRole('link', { name: /Nc3/ }));

    expect({
      title,
      rows,
      location: `${view.location().pathname}${view.location().search}`,
    }).toEqual({
      title: 'Browse Italian',
      rows: ['1.e4', '1…e5', '1…c5'],
      location: routes.build(white.id, parseMoves('1.e4 c5 2.Nc3')),
    });
  });

  it('should collapse and expand a fork', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    const white = await api.seed.repertoire('white');
    await api.seed.line(white.id, '1.e4 e5 2.Nf3');
    await api.seed.line(white.id, '1.e4 c5 2.Nc3');
    const view = renderScreen(<BrowseScreen />, { route: routes.browse(white.id), path: paths.browse });

    await view.user.click(await screen.findByRole('button', { name: 'Collapse' }));
    const collapsed = screen.getAllByRole('treeitem').length;
    await view.user.click(screen.getByRole('button', { name: 'Expand' }));

    expect({ collapsed, expanded: screen.getAllByRole('treeitem').length }).toEqual({ collapsed: 1, expanded: 3 });
  });

  it('should keep every fork open while a filter is on', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    const white = await api.seed.repertoire('white');
    await api.seed.line(white.id, '1.e4 e5 2.Nf3');
    await api.seed.line(white.id, '1.e4 c5 2.Nc3');
    const view = renderScreen(<BrowseScreen />, { route: routes.browse(white.id), path: paths.browse });

    await view.user.click(await screen.findByRole('button', { name: 'Collapse' }));
    await view.user.click(screen.getByRole('radio', { name: /^Due/ }));

    expect({
      carets: screen.queryAllByRole('button', { name: /^(Collapse|Expand)$/ }),
      expanded: screen.getAllByRole('treeitem').map((item) => item.getAttribute('aria-expanded')),
    }).toEqual({ carets: [], expanded: ['true', null, null] });
  });

  it('should filter the tree to the due moves', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    const white = await api.seed.repertoire('white');
    await api.seed.line(white.id, '1.e4 e5 2.Nf3');
    const view = renderScreen(<BrowseScreen />, { route: routes.browse(white.id), path: paths.browse });

    await screen.findByRole('tree');
    await view.user.click(screen.getByRole('radio', { name: 'Due (2)' }));
    const due = within(screen.getByRole('tree')).getAllByLabelText('due').length;
    await view.user.click(screen.getByRole('radio', { name: 'Gaps (0)' }));

    expect({
      due,
      gaps: screen.getByText('No gaps in your saved lines').textContent,
      hint: screen.getByText('Switch to All lines to see the whole repertoire.').textContent,
    }).toEqual({
      due: 2,
      gaps: 'No gaps in your saved lines',
      hint: 'Switch to All lines to see the whole repertoire.',
    });
  });

  it('should load the tree again after a failure', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    const white = await api.seed.repertoire('white');
    await api.seed.line(white.id, '1.e4');
    api.failRoute('GET', '/api/repertoires/:id/tree', 500, { error: 'database is locked' }, { times: 1 });
    const view = renderScreen(<BrowseScreen />, { route: routes.browse(white.id), path: paths.browse });

    await view.user.click(await screen.findByRole('button', { name: 'Try again' }));
    const tree = await screen.findByRole('tree');

    expect({
      error: screen.queryByText('Could not load this repertoire'),
      rows: within(tree)
        .getAllByRole('treeitem')
        .map((item) => within(item).getAllByRole('link')[0]?.textContent),
    }).toEqual({ error: null, rows: ['1.e4'] });
  });
});
