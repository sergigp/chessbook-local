import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { epdAfterLine } from '@chessbook/domain/chess/position';
import { paths, routes } from '../routes';
import { inProcessApi, parseMoves } from '../test-support/in-process-api';
import { renderScreen } from '../test-support/render';
import { TreeScreen } from './tree-screen';

const ENDPOINTS = ['GET /api/repertoires', 'GET /api/repertoires/:id/tree'];

describe('TreeScreen', () => {
  it('should show the first White repertoire when none is chosen', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    const black = await api.seed.repertoire('black', 'Sicilian');
    await api.seed.line(black.id, '1.e4 c5');
    const white = await api.seed.repertoire('white', 'Italian');
    await api.seed.line(white.id, '1.e4 e5 2.Nf3');
    renderScreen(<TreeScreen />, { route: routes.tree(), path: paths.tree });

    const tree = await screen.findByRole('tree', { name: 'Repertoire tree' });
    const picker = screen.getByRole('combobox', { name: 'Repertoire' });

    expect({ rows: rowLabels(tree), picked: selectedLabel(picker) }).toEqual({ rows: ['1.e4'], picked: 'Italian' });
  });

  it('should switch repertoire from the picker', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    const white = await api.seed.repertoire('white', 'Italian');
    await api.seed.line(white.id, '1.e4 e5 2.Nf3');
    const black = await api.seed.repertoire('black', 'Sicilian');
    await api.seed.line(black.id, '1.e4 c5 2.Nf3 d6');
    const view = renderScreen(<TreeScreen />, {
      route: routes.tree({ repertoireId: white.id, line: parseMoves('1.e4') }),
      path: paths.tree,
    });
    await screen.findByRole('tree', { name: 'Repertoire tree' });

    await view.user.selectOptions(screen.getByRole('combobox', { name: 'Repertoire' }), 'Sicilian');
    await screen.findByRole('button', { name: /^d6/ });

    expect({
      location: `${view.location().pathname}${view.location().search}`,
      moves: moveButtons(screen.getByRole('tree')).map((button) => button.textContent),
      current: screen.queryAllByRole('button', { current: true }),
    }).toEqual({
      location: routes.tree({ repertoireId: black.id }),
      moves: ['1.e4', 'c5', '2.Nf3', 'd6'],
      current: [],
    });
  });

  it('should fall back to the first repertoire if the chosen one is gone', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    const white = await api.seed.repertoire('white', 'Italian');
    await api.seed.line(white.id, '1.e4 e5 2.Nf3');
    renderScreen(<TreeScreen />, { route: routes.tree({ repertoireId: 'nope' }), path: paths.tree });

    const tree = await screen.findByRole('tree', { name: 'Repertoire tree' });

    expect({
      rows: rowLabels(tree),
      picked: selectedLabel(screen.getByRole('combobox', { name: 'Repertoire' })),
    }).toEqual({ rows: ['1.e4'], picked: 'Italian' });
  });

  it('should say there are no repertoires', async () => {
    await inProcessApi({ endpoints: ENDPOINTS });
    const view = renderScreen(<TreeScreen />, {
      route: routes.tree(),
      path: paths.tree,
      routes: { [paths.home]: <p>Home</p> },
    });

    await screen.findByText('No repertoires yet');
    await view.user.click(screen.getByRole('button', { name: 'Back to home' }));

    expect(view.location().pathname).toBe(routes.home());
  });

  it('should say the repertoire could not be loaded instead of showing it empty', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    const white = await api.seed.repertoire('white');
    api.failRoute('GET', '/api/repertoires/:id/tree', 500, { error: 'database is locked' });

    renderScreen(<TreeScreen />, { route: routes.tree({ repertoireId: white.id }), path: paths.tree });

    await screen.findByText('Could not load this repertoire');
    expect({
      empty: screen.queryByText('Nothing saved yet'),
      retry: screen.queryByRole('button', { name: 'Try again' }) !== null,
    }).toEqual({ empty: null, retry: true });
  });

  it('should invite to start building an empty repertoire', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    const white = await api.seed.repertoire('white', 'Italian');
    const view = renderScreen(<TreeScreen />, {
      route: routes.tree({ repertoireId: white.id }),
      path: paths.tree,
      routes: { [paths.build]: <p>Builder</p> },
    });

    await screen.findByText('Nothing saved yet');
    await view.user.click(screen.getByRole('button', { name: 'Start building' }));
    expect(view.location().pathname).toBe(routes.build(white.id));
  });

  it('should show the saved lines as a tree', async () => {
    const api = await inProcessApi({ endpoints: [...ENDPOINTS, 'GET /api/settings', 'GET /api/practice/overview'] });
    const white = await api.seed.repertoire('white', 'Italian');
    await api.seed.line(white.id, '1.e4 e5 2.Nf3');
    await api.seed.line(white.id, '1.e4 c5 2.Nc3');
    renderScreen(<TreeScreen />, { route: routes.tree({ repertoireId: white.id }), path: paths.tree, shell: true });

    const tree = await screen.findByRole('tree', { name: 'Repertoire tree' });
    const breadcrumb = screen.getByRole('navigation', { name: 'Breadcrumb' });

    expect({
      rows: rowLabels(tree),
      crumbs: within(breadcrumb)
        .getAllByText(/./)
        .map((crumb) => crumb.textContent),
    }).toEqual({ rows: ['1.e4', '1…e5', '1…c5'], crumbs: ['Home', 'Tree'] });
  });

  it('should select a move and show its position', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    const white = await api.seed.repertoire('white', 'Italian');
    await api.seed.line(white.id, '1.e4 e5 2.Nf3');
    await api.seed.line(white.id, '1.e4 c5 2.Nc3');
    const view = renderScreen(<TreeScreen />, { route: routes.tree({ repertoireId: white.id }), path: paths.tree });
    const tree = await screen.findByRole('tree', { name: 'Repertoire tree' });
    const hint = screen.getByText('Select a move to see its position and trim it.').textContent;

    await view.user.click(within(tree).getByRole('button', { name: '1…c5' }));

    expect({
      hint,
      location: `${view.location().pathname}${view.location().search}`,
      current: screen.getAllByRole('button', { current: true }).map((button) => button.textContent),
      builder: screen.getByRole('link', { name: 'Open in builder' }).getAttribute('href'),
      trim: screen.queryByRole('button', { name: 'Trim branch…' }) !== null,
      hintAfter: screen.queryByText('Select a move to see its position and trim it.'),
    }).toEqual({
      hint: 'Select a move to see its position and trim it.',
      location: routes.tree({ repertoireId: white.id, line: parseMoves('1.e4 c5') }),
      current: ['1…c5'],
      builder: routes.build(white.id, parseMoves('1.e4 c5')),
      trim: true,
      hintAfter: null,
    });
  });

  it('should not ask to trim a selected move until asked', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    const white = await api.seed.repertoire('white');
    await api.seed.line(white.id, '1.e4 e5 2.Nf3');
    renderScreen(<TreeScreen />, {
      route: routes.tree({ repertoireId: white.id, line: parseMoves('1.e4 e5') }),
      path: paths.tree,
    });

    const trim = await screen.findByRole('button', { name: 'Trim branch…' });

    expect({ trim: trim.textContent, dialog: screen.queryByRole('dialog') }).toEqual({
      trim: 'Trim branch…',
      dialog: null,
    });
  });

  it('should ignore a selected line that is not in the tree', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    const white = await api.seed.repertoire('white');
    await api.seed.line(white.id, '1.e4 e5 2.Nf3');
    renderScreen(<TreeScreen />, {
      route: routes.tree({ repertoireId: white.id, line: parseMoves('1.d4') }),
      path: paths.tree,
    });

    await screen.findByRole('tree', { name: 'Repertoire tree' });

    expect({
      hint: screen.queryByText('Select a move to see its position and trim it.') !== null,
      current: screen.queryAllByRole('button', { current: true }),
      trim: screen.queryByRole('button', { name: 'Trim branch…' }),
    }).toEqual({ hint: true, current: [], trim: null });
  });

  it('should trim a branch and select its parent', async () => {
    const api = await inProcessApi({ endpoints: [...ENDPOINTS, 'DELETE /api/repertoires/:id/moves'] });
    const white = await api.seed.repertoire('white');
    await api.seed.line(white.id, '1.e4 e5 2.Nf3');
    await api.seed.line(white.id, '1.e4 c5 2.Nc3');
    const view = renderScreen(<TreeScreen />, { route: routes.tree({ repertoireId: white.id }), path: paths.tree });
    await view.user.click(await screen.findByRole('button', { name: '1…c5' }));

    await view.user.click(screen.getByRole('button', { name: 'Trim branch…' }));
    const dialog = screen.getByRole('dialog', { name: 'Trim 1…c5?' });
    const description = within(dialog).getByText(/^Removes/).textContent;
    await view.user.click(within(dialog).getByRole('button', { name: 'Trim' }));
    await screen.findByText('Removed c5 and 1 move after it');
    await waitFor(() => expect(screen.queryByRole('button', { name: '1…c5' })).toBeNull());

    expect({
      description,
      requests: api.requestsTo('DELETE', '/api/repertoires/:id/moves').map((request) => request.body),
      undo: screen.queryByRole('button', { name: 'Undo' }),
      dialog: screen.queryByRole('dialog'),
      moves: moveButtons(screen.getByRole('tree')).map((button) => button.textContent),
      current: screen.getAllByRole('button', { current: true }).map((button) => button.textContent),
      location: `${view.location().pathname}${view.location().search}`,
      exported: (await api.read.exportPgn(white.id)).includes('c5'),
    }).toEqual({
      description: 'Removes 1…c5 and up to 1 move after it, with their practice history. This cannot be undone.',
      requests: [{ epd: epdAfterLine(parseMoves('1.e4')), uci: 'c7c5' }],
      undo: null,
      dialog: null,
      moves: ['1.e4', 'e5', '2.Nf3'],
      current: ['1.e4'],
      location: routes.tree({ repertoireId: white.id, line: parseMoves('1.e4') }),
      exported: false,
    });
  });

  it('should trim and open the builder before the trimmed move', async () => {
    const api = await inProcessApi({ endpoints: [...ENDPOINTS, 'DELETE /api/repertoires/:id/moves'] });
    const white = await api.seed.repertoire('white');
    await api.seed.line(white.id, '1.e4 e5 2.Nf3');
    await api.seed.line(white.id, '1.e4 c5 2.Nc3');
    const view = renderScreen(<TreeScreen />, {
      route: routes.tree({ repertoireId: white.id, line: parseMoves('1.e4 c5') }),
      path: paths.tree,
      routes: { [paths.build]: <p>Builder</p> },
    });

    await view.user.click(await screen.findByRole('button', { name: 'Trim branch…' }));
    await view.user.click(screen.getByRole('button', { name: 'Trim and rebuild' }));
    await screen.findByText('Builder');

    expect({
      location: `${view.location().pathname}${view.location().search}`,
      requests: api.requestsTo('DELETE', '/api/repertoires/:id/moves').map((request) => request.body),
    }).toEqual({
      location: routes.build(white.id, parseMoves('1.e4')),
      requests: [{ epd: epdAfterLine(parseMoves('1.e4')), uci: 'c7c5' }],
    });
  });

  it('should undo a single-move trim', async () => {
    const api = await inProcessApi({
      endpoints: [...ENDPOINTS, 'DELETE /api/repertoires/:id/moves', 'POST /api/repertoires/:id/moves/restore'],
    });
    const white = await api.seed.repertoire('white');
    await api.seed.line(white.id, '1.e4 e5 2.Nf3');
    const view = renderScreen(<TreeScreen />, {
      route: routes.tree({ repertoireId: white.id, line: parseMoves('1.e4 e5 2.Nf3') }),
      path: paths.tree,
    });

    await view.user.click(await screen.findByRole('button', { name: 'Trim branch…' }));
    const description = within(screen.getByRole('dialog', { name: 'Trim 2.Nf3?' })).getByText(/^Removes/).textContent;
    await view.user.click(screen.getByRole('button', { name: 'Trim' }));
    const toast = (await screen.findByText('Removed Nf3')).textContent;
    await waitFor(() => expect(screen.queryByText('2.Nf3')).toBeNull());
    await view.user.click(screen.getByRole('button', { name: 'Undo' }));
    await screen.findByText('2.Nf3');

    expect({
      description,
      toast,
      restores: api.requestsTo('POST', '/api/repertoires/:id/moves/restore').length,
      moves: moveButtons(screen.getByRole('tree')).map((button) => button.textContent),
    }).toEqual({
      description: 'Removes 2.Nf3 and its practice history.',
      toast: 'Removed Nf3',
      restores: 1,
      moves: ['1.e4', 'e5', '2.Nf3'],
    });
  });

  it('should undo a trim in its repertoire after switching repertoire', async () => {
    const api = await inProcessApi({
      endpoints: [...ENDPOINTS, 'DELETE /api/repertoires/:id/moves', 'POST /api/repertoires/:id/moves/restore'],
    });
    const white = await api.seed.repertoire('white', 'Italian');
    await api.seed.line(white.id, '1.e4 e5 2.Nf3');
    const black = await api.seed.repertoire('black', 'Sicilian');
    await api.seed.line(black.id, '1.e4 c5 2.Nf3 d6');
    const view = renderScreen(<TreeScreen />, {
      route: routes.tree({ repertoireId: white.id, line: parseMoves('1.e4 e5 2.Nf3') }),
      path: paths.tree,
    });

    await view.user.click(await screen.findByRole('button', { name: 'Trim branch…' }));
    await view.user.click(screen.getByRole('button', { name: 'Trim' }));
    await screen.findByText('Removed Nf3');
    await view.user.selectOptions(screen.getByRole('combobox', { name: 'Repertoire' }), 'Sicilian');
    await screen.findByRole('button', { name: /^d6/ });
    await view.user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(async () => expect(await api.read.exportPgn(white.id)).toContain('Nf3'));

    expect(api.requestsTo('POST', '/api/repertoires/:id/moves/restore').map((request) => request.path)).toEqual([
      `/api/repertoires/${white.id}/moves/restore`,
    ]);
  });

  it('should fail to undo a trim if the server refuses', async () => {
    const api = await inProcessApi({ endpoints: [...ENDPOINTS, 'DELETE /api/repertoires/:id/moves'] });
    const white = await api.seed.repertoire('white');
    await api.seed.line(white.id, '1.e4 e5 2.Nf3');
    api.failRoute('POST', '/api/repertoires/:id/moves/restore', 500, { error: 'database is locked' });
    const view = renderScreen(<TreeScreen />, {
      route: routes.tree({ repertoireId: white.id, line: parseMoves('1.e4 e5 2.Nf3') }),
      path: paths.tree,
    });

    await view.user.click(await screen.findByRole('button', { name: 'Trim branch…' }));
    await view.user.click(screen.getByRole('button', { name: 'Trim' }));
    await screen.findByText('Removed Nf3');
    await waitFor(() => expect(screen.queryByText('2.Nf3')).toBeNull());
    await view.user.click(screen.getByRole('button', { name: 'Undo' }));
    const toast = (await screen.findByText('database is locked')).textContent;

    expect({
      toast,
      moves: moveButtons(screen.getByRole('tree')).map((button) => button.textContent),
    }).toEqual({ toast: 'database is locked', moves: ['1.e4', 'e5'] });
  });

  it('should keep the branch if trimming is cancelled', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    const white = await api.seed.repertoire('white');
    await api.seed.line(white.id, '1.e4 e5 2.Nf3');
    await api.seed.line(white.id, '1.e4 c5 2.Nc3');
    const view = renderScreen(<TreeScreen />, {
      route: routes.tree({ repertoireId: white.id, line: parseMoves('1.e4 c5') }),
      path: paths.tree,
    });

    await view.user.click(await screen.findByRole('button', { name: 'Trim branch…' }));
    await view.user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }));

    expect({
      dialog: screen.queryByRole('dialog'),
      requests: api.requestsTo('DELETE', '/api/repertoires/:id/moves'),
      current: screen.getAllByRole('button', { current: true }).map((button) => button.textContent),
    }).toEqual({ dialog: null, requests: [], current: ['1…c5'] });
  });

  it('should fail to trim if the server refuses', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    const white = await api.seed.repertoire('white');
    await api.seed.line(white.id, '1.e4 e5 2.Nf3');
    await api.seed.line(white.id, '1.e4 c5 2.Nc3');
    api.failRoute('DELETE', '/api/repertoires/:id/moves', 500, { error: 'database is locked' });
    const view = renderScreen(<TreeScreen />, {
      route: routes.tree({ repertoireId: white.id, line: parseMoves('1.e4 c5') }),
      path: paths.tree,
    });

    await view.user.click(await screen.findByRole('button', { name: 'Trim branch…' }));
    await view.user.click(screen.getByRole('button', { name: 'Trim' }));
    const toast = (await screen.findByText('database is locked')).textContent;

    expect({
      toast,
      dialog: screen.queryByRole('dialog'),
      kept: screen.queryByRole('button', { name: '1…c5' }) !== null,
    }).toEqual({ toast: 'database is locked', dialog: null, kept: true });
  });

  it('should collapse and expand a fork', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    const white = await api.seed.repertoire('white');
    await api.seed.line(white.id, '1.e4 e5 2.Nf3');
    await api.seed.line(white.id, '1.e4 c5 2.Nc3');
    const view = renderScreen(<TreeScreen />, { route: routes.tree({ repertoireId: white.id }), path: paths.tree });

    await view.user.click(await screen.findByRole('button', { name: 'Collapse' }));
    const collapsed = screen.getAllByRole('treeitem').length;
    await view.user.click(screen.getByRole('button', { name: 'Expand' }));

    expect({ collapsed, expanded: screen.getAllByRole('treeitem').length }).toEqual({ collapsed: 1, expanded: 3 });
  });

  it('should open the forks again after switching repertoire from the picker', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    const white = await api.seed.repertoire('white', 'Italian');
    await api.seed.line(white.id, '1.e4 e5 2.Nf3');
    await api.seed.line(white.id, '1.e4 c5 2.Nc3');
    const black = await api.seed.repertoire('black', 'Sicilian');
    await api.seed.line(black.id, '1.e4 c5');
    await api.seed.line(black.id, '1.e4 e6');
    const view = renderScreen(<TreeScreen />, { route: routes.tree({ repertoireId: white.id }), path: paths.tree });

    await view.user.click(await screen.findByRole('button', { name: 'Collapse' }));
    await view.user.selectOptions(screen.getByRole('combobox', { name: 'Repertoire' }), 'Sicilian');
    await screen.findByRole('button', { name: /^1…e6/ });

    expect(screen.getAllByRole('treeitem').map((item) => item.getAttribute('aria-expanded'))).toEqual([
      'true',
      null,
      null,
    ]);
  });

  it('should keep every fork open while a filter is on', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    const white = await api.seed.repertoire('white');
    await api.seed.line(white.id, '1.e4 e5 2.Nf3');
    await api.seed.line(white.id, '1.e4 c5 2.Nc3');
    const view = renderScreen(<TreeScreen />, { route: routes.tree({ repertoireId: white.id }), path: paths.tree });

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
    const view = renderScreen(<TreeScreen />, { route: routes.tree({ repertoireId: white.id }), path: paths.tree });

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
    const view = renderScreen(<TreeScreen />, { route: routes.tree({ repertoireId: white.id }), path: paths.tree });

    await view.user.click(await screen.findByRole('button', { name: 'Try again' }));
    const tree = await screen.findByRole('tree');

    expect({ error: screen.queryByText('Could not load this repertoire'), rows: rowLabels(tree) }).toEqual({
      error: null,
      rows: ['1.e4'],
    });
  });
});

/** The first move of every row of the tree. */
function rowLabels(tree: HTMLElement): (string | null | undefined)[] {
  return within(tree)
    .getAllByRole('treeitem')
    .map((item) => moveButtons(item)[0]?.textContent);
}

/** The label of the chosen option of a `<select>`. */
function selectedLabel(select: HTMLElement): string | undefined {
  return within(select)
    .getAllByRole<HTMLOptionElement>('option')
    .find((option) => option.selected)?.textContent;
}

/** The move buttons inside `element`, without the fork carets. */
function moveButtons(element: HTMLElement): HTMLElement[] {
  return within(element)
    .getAllByRole('button')
    .filter((button) => !['Collapse', 'Expand'].includes(button.getAttribute('aria-label') ?? ''));
}
