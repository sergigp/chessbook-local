import { screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Epd } from '@chessbook/domain/chess/epd';
import { epdAfterLine } from '@chessbook/domain/chess/position';
import type { San } from '@chessbook/domain/chess/san';
import type { Uci } from '@chessbook/domain/chess/uci';
import { paths, routes } from '../routes';
import { boardGestures, playOnBoard } from '../test-support/board';
import { inProcessApi, parseMoves } from '../test-support/in-process-api';
import { renderScreen, type RenderedScreen } from '../test-support/render';
import { BuilderScreen } from './builder-screen';

const ENDPOINTS = [
  'DELETE /api/repertoires/:id/moves',
  'GET /api/positions/plans',
  'GET /api/positions/report',
  'GET /api/practice/overview',
  'GET /api/repertoires/:id/overview',
  'GET /api/repertoires/:id/tree',
  'GET /api/settings',
  'PATCH /api/repertoires/:id/moves',
  'POST /api/repertoires/:id/moves',
  'POST /api/repertoires/:id/moves/restore',
  'PUT /api/repertoires/:id/notes',
];

const PATH = paths.build;
const MOVES = '/api/repertoires/:id/moves';

describe('BuilderScreen', () => {
  beforeEach(() => boardGestures());

  describe('position report', () => {
    it('should show the candidate moves and a gap for the first move of an empty repertoire', async () => {
      const api = await inProcessApi({ endpoints: ENDPOINTS, recorded: true });
      const white = await api.seed.repertoire('white');
      renderBuilder(white.id);

      const candidates = await screen.findByRole('list', { name: 'Candidate moves' });

      expect({
        title: screen.getByRole('heading', { level: 2 }).textContent,
        gap: screen.queryByText('This position is a gap') !== null,
        first: within(candidates).getAllByRole('button')[0]?.textContent,
        rows: within(candidates).getAllByRole('button').length,
        more: screen.getByRole('button', { name: 'Show 14 more' }) !== null,
        eval: screen.getByRole('meter', { name: 'Engine evaluation' }).getAttribute('aria-valuetext'),
      }).toEqual({
        title: 'Choose your first move',
        gap: true,
        first: expect.stringMatching(/^e4.*\+0\.2/),
        rows: 6,
        more: true,
        eval: '+0.19',
      });
    });

    it('should show every candidate once more rows are requested', async () => {
      const api = await inProcessApi({ endpoints: ENDPOINTS, recorded: true });
      const white = await api.seed.repertoire('white');
      const view = renderBuilder(white.id);

      await view.user.click(await screen.findByRole('button', { name: 'Show 14 more' }));

      expect(within(screen.getByRole('list', { name: 'Candidate moves' })).getAllByRole('button')).toHaveLength(20);
    });

    it('should show the saved move and the incidence of a position on the own turn', async () => {
      const api = await inProcessApi({ endpoints: ENDPOINTS, recorded: true });
      const white = await api.seed.repertoire('white');
      await api.seed.line(white.id, '1.e4 e5 2.Nf3');
      renderBuilder(white.id, '1.e4 e5');

      const saved = await savedMoveCard('2.Nf3');

      expect({
        title: screen.getByRole('heading', { level: 2 }).textContent,
        subtitle: screen.getByText(/You reach this position in/).textContent,
        saved: saved.textContent,
        gap: screen.queryByText('This position is a gap'),
        section: screen.queryByText('Change your move or add an alternative') !== null,
        candidates: candidateSans(),
      }).toEqual({
        title: 'Choose a response to 1…e5',
        subtitle: 'You reach this position in 46% of games',
        saved: expect.stringContaining('2.Nf3'),
        gap: null,
        section: true,
        candidates: ['Bc4', 'f4', 'd4', 'Nc3', 'd3', 'Qh5'],
      });
    });

    it('should show the opening name instead of the incidence when the repertoire has no coverage data', async () => {
      const api = await inProcessApi({ endpoints: ENDPOINTS, recorded: true });
      const white = await api.seed.repertoire('white');
      api.overrideRoute('GET', '/api/positions/report', async (request) => {
        const response = await api.forward(request);
        const { incidence: _incidence, ...report } = (await response.json()) as Record<string, unknown>;
        return Response.json(report);
      });
      renderBuilder(white.id, '1.e4 c5');

      await screen.findByRole('list', { name: 'Candidate moves' });
      expect({
        subtitle: screen.getByRole('heading', { level: 2 }).nextElementSibling?.textContent,
        incidence: screen.queryByText(/You reach this position/),
      }).toEqual({ subtitle: 'Sicilian Defense', incidence: null });
    });

    it('should show placeholder rows until the position report arrives', async () => {
      const api = await inProcessApi({ endpoints: ENDPOINTS, recorded: true });
      const white = await api.seed.repertoire('white');
      const releaseReport = api.delayRoute('GET', '/api/positions/report');
      renderBuilder(white.id);

      await screen.findByRole('heading', { name: 'Choose your first move' });
      const before = screen.queryByRole('list', { name: 'Candidate moves' });
      releaseReport();
      await screen.findByRole('list', { name: 'Candidate moves' });

      expect({ before, first: candidateSans()[0] }).toEqual({ before: null, first: 'e4' });
    });

    it('should tell the user to play any move when no games reach the position', async () => {
      const api = await inProcessApi({ endpoints: ENDPOINTS });
      const white = await api.seed.repertoire('white');
      renderBuilder(white.id);

      await screen.findByText('No games reach this position at your level. Play any move on the board.');
      expect({
        candidates: screen.queryByRole('list', { name: 'Candidate moves' }),
        stats: screen.queryByText('Loading statistics…') !== null,
      }).toEqual({ candidates: null, stats: true });
    });

    it('should tell the user to play the opponent move when no games continue', async () => {
      const api = await inProcessApi({ endpoints: ENDPOINTS });
      const black = await api.seed.repertoire('black');
      renderBuilder(black.id);

      await screen.findByText("No games continue from here. Play your opponent's move on the board.");
      expect({
        title: screen.getByRole('heading', { level: 2 }).textContent,
        replies: screen.queryByRole('list', { name: 'Opponent replies' }),
      }).toEqual({ title: 'Which first move do you want to prepare against?', replies: null });
    });

    it('should report a position that fails to load and retry it', async () => {
      const api = await inProcessApi({ endpoints: ENDPOINTS, recorded: true });
      const white = await api.seed.repertoire('white');
      api.failRoute('GET', '/api/positions/report', 500, { error: 'Explorer down' });
      const view = renderBuilder(white.id);

      await screen.findByText('Could not load this position: Explorer down');
      api.overrideRoute('GET', '/api/positions/report', api.forward);
      await view.user.click(screen.getByRole('button', { name: 'Try again' }));
      await screen.findByRole('list', { name: 'Candidate moves' });

      expect({
        error: screen.queryByText('Could not load this position: Explorer down'),
        first: candidateSans()[0],
      }).toEqual({ error: null, first: 'e4' });
    });

    it('should show the saved move of a transposed position', async () => {
      const api = await inProcessApi({ endpoints: ENDPOINTS, recorded: true });
      const white = await api.seed.repertoire('white');
      await api.seed.line(white.id, '1.e4 e5 2.Nf3 Nc6 3.Bc4');
      renderBuilder(white.id, '1.Nf3 Nc6 2.e4 e5');

      const saved = await savedMoveCard('3.Bc4');

      expect({ title: screen.getByRole('heading', { level: 2 }).textContent, saved: saved.textContent }).toEqual({
        title: 'Choose a response to 2…e5',
        saved: '3.Bc4ContinueAdd noteDisableRemove',
      });
    });

    it('should start from the initial position if the line in the URL is illegal', async () => {
      const api = await inProcessApi({ endpoints: ENDPOINTS, recorded: true });
      const white = await api.seed.repertoire('white');
      renderScreen(<BuilderScreen />, { route: `${routes.build(white.id)}?line=e2e5`, path: PATH });

      await screen.findByRole('list', { name: 'Candidate moves' });
      expect({
        title: screen.getByRole('heading', { level: 2 }).textContent,
        moves: screen.getByText('Starting position').textContent,
      }).toEqual({ title: 'Choose your first move', moves: 'Starting position' });
    });

    it('should show the repertoire and its coverage in the breadcrumb', async () => {
      const api = await inProcessApi({ endpoints: ENDPOINTS, recorded: true });
      const white = await api.seed.repertoire('white', 'Italian');
      await api.seed.line(white.id, '1.e4 e5 2.Nf3');
      renderScreen(<BuilderScreen />, { route: routes.build(white.id), path: PATH, shell: true });

      const crumbs = await screen.findByRole('navigation', { name: 'Breadcrumb' });
      const coverage = await within(crumbs).findByText(/complete$/);

      expect({
        coverage: coverage.textContent,
        repertoire: within(crumbs).getByRole('link', { name: 'Italian' }).getAttribute('href'),
      }).toEqual({ coverage: '2% complete', repertoire: routes.repertoire(white.id) });
    });

    it('should offer to go home if the repertoire does not exist', async () => {
      await inProcessApi({ endpoints: ENDPOINTS, recorded: true });
      const view = renderScreen(<BuilderScreen />, {
        route: routes.build('missing'),
        path: PATH,
        routes: { '/': <p>Home</p> },
      });

      await view.user.click(await screen.findByRole('button', { name: 'Back to home' }));

      await screen.findByText('Home');
      expect({ title: screen.queryByText('Repertoire not found'), location: view.location().pathname }).toEqual({
        title: null,
        location: routes.home(),
      });
    });
  });

  describe('line end', () => {
    it('should explain a winning position and end the line there', async () => {
      const api = await inProcessApi({ endpoints: ENDPOINTS, recorded: true });
      const white = await api.seed.repertoire('white');
      await api.seed.evaluation(NXE5_LINE, { cp: 180 }, 'd8e7');
      renderBuilder(white.id, NXE5_LINE);

      const callout = await screen.findByRole('region', { name: 'Line end' });
      await within(callout).findByText(/No typical plans|Typical plans/);

      expect({
        heading: within(callout).getByRole('heading').textContent,
        bestMove: within(callout).queryByText("Engine's best move: Qe7") !== null,
        material: within(callout).queryByText('You are up 1 point of material') !== null,
        gap: screen.queryByText('This position is a gap'),
      }).toEqual({
        heading: "You're winning (+1.8): this line can end here",
        bestMove: true,
        material: true,
        gap: null,
      });
    });

    it('should label replies optional and not auto-play after a move that wins', async () => {
      const api = await inProcessApi({ endpoints: ENDPOINTS, recorded: true });
      const white = await api.seed.repertoire('white');
      await api.seed.line(white.id, '1.e4 e5 2.Nf3');
      await api.seed.evaluation(NXE5_LINE, { cp: 180 }, 'd8e7');
      api.server.explorer.setLichess(epdAfter(NXE5_LINE), nxe5Replies());
      const view = renderBuilder(white.id, '1.e4 e5 2.Nf3 f6');

      await screen.findByRole('heading', { name: 'Choose a response to 2…f6' });
      playOnBoard('f3', 'e5');
      await screen.findByRole('region', { name: 'Line end' });
      const replies = await screen.findByRole('list', { name: 'Opponent replies' });

      expect({
        line: lineOf(view),
        saves: bodies(api.requestsTo('POST', MOVES)),
        autoReplying: screen.queryByText('Playing the most likely reply…'),
        statuses: within(replies)
          .getAllByRole('button')
          .map((row) => /(Optional|Needs a move|Rare|Prepared)$/.exec(row.textContent)?.[1]),
      }).toEqual({
        line: parseMoves(NXE5_LINE).join(','),
        saves: [{ line: parseMoves(NXE5_LINE) }],
        autoReplying: null,
        statuses: ['Optional', 'Optional'],
      });
    });

    it('should note where the line ended past the winning position', async () => {
      const api = await inProcessApi({ endpoints: ENDPOINTS, recorded: true });
      const white = await api.seed.repertoire('white');
      await api.seed.line(white.id, '1.e4 e5 2.Nf3');
      await api.seed.evaluation(NXE5_LINE, { cp: 180 }, 'd8e7');
      renderBuilder(white.id, `${NXE5_LINE} Qe7`);

      const note = await screen.findByText(/^This line ended after/);

      expect({
        note: note.textContent,
        callout: screen.queryByRole('region', { name: 'Line end' }),
        gap: screen.queryByText('This position is a gap'),
      }).toEqual({
        note: 'This line ended after 3.Nxe5 (+1.8). Moves from here are optional.',
        callout: null,
        gap: null,
      });
    });
  });

  describe('opponent replies', () => {
    it('should mark replies as prepared, needing a move or rare', async () => {
      const api = await inProcessApi({ endpoints: ENDPOINTS, recorded: true });
      const white = await api.seed.repertoire('white');
      await api.seed.line(white.id, '1.e4 e5 2.Nf3');
      const view = renderBuilder(white.id, '1.e4');

      await view.user.click(await screen.findByRole('button', { name: 'Show 14 more' }));
      const rows = within(screen.getByRole('list', { name: 'Opponent replies' })).getAllByRole('button');

      expect({
        title: screen.getByRole('heading', { level: 2 }).textContent,
        e5: rows[0]?.textContent,
        c5: rows[1]?.textContent,
        last: rows.at(-1)?.textContent,
      }).toEqual({
        title: 'What will your opponent play after 1.e4?',
        e5: expect.stringMatching(/^46%e5.*Prepared$/),
        c5: expect.stringMatching(/^17%c5Sicilian Defense.*Needs a move$/),
        last: expect.stringMatching(/Rare$/),
      });
    });

    it('should go to a chosen reply without saving it', async () => {
      const api = await inProcessApi({ endpoints: ENDPOINTS, recorded: true });
      const white = await api.seed.repertoire('white');
      const view = renderBuilder(white.id, '1.e4');

      await view.user.click(await replyButton('c5'));

      await screen.findByRole('heading', { name: 'Choose a response to 1…c5' });
      expect({ line: lineOf(view), saves: api.requestsTo('POST', MOVES) }).toEqual({ line: 'e2e4,c7c5', saves: [] });
    });

    it('should step forward to the most likely reply that still needs a move', async () => {
      const api = await inProcessApi({ endpoints: ENDPOINTS, recorded: true });
      const white = await api.seed.repertoire('white');
      await api.seed.line(white.id, '1.e4 e5 2.Nf3');
      const view = renderBuilder(white.id, '1.e4');

      await screen.findByRole('list', { name: 'Opponent replies' });
      await view.user.keyboard('{ArrowRight}');

      await waitFor(() => expect(lineOf(view)).toBe('e2e4,c7c5'));
    });
  });

  describe('adding moves', () => {
    it('should save a chosen candidate and play the most likely reply', async () => {
      const api = await inProcessApi({ endpoints: ENDPOINTS, recorded: true });
      const white = await api.seed.repertoire('white');
      const view = renderBuilder(white.id);

      await view.user.click(await candidateButton('e4'));

      await screen.findByRole('heading', { name: 'Choose a response to 1…e5' });
      expect({ line: lineOf(view), saves: bodies(api.requestsTo('POST', MOVES)) }).toEqual({
        line: 'e2e4,e7e5',
        saves: [{ line: ['e2e4'] }],
      });
    });

    it('should save a move played on the board', async () => {
      const api = await inProcessApi({ endpoints: ENDPOINTS, recorded: true });
      const white = await api.seed.repertoire('white');
      const view = renderBuilder(white.id);

      await screen.findByRole('list', { name: 'Candidate moves' });
      playOnBoard('e2', 'e4');

      await waitFor(() => expect(lineOf(view)).toBe('e2e4,e7e5'));
      expect(bodies(api.requestsTo('POST', MOVES))).toEqual([{ line: ['e2e4'] }]);
    });

    it('should go to the opponent move played on the board without saving it', async () => {
      const api = await inProcessApi({ endpoints: ENDPOINTS, recorded: true });
      const white = await api.seed.repertoire('white');
      const view = renderBuilder(white.id, '1.e4');

      await screen.findByRole('list', { name: 'Opponent replies' });
      playOnBoard('c7', 'c5');

      await waitFor(() => expect(lineOf(view)).toBe('e2e4,c7c5'));
      expect(api.requestsTo('POST', MOVES)).toEqual([]);
    });

    it('should save a promotion to the chosen piece', async () => {
      const api = await inProcessApi({ endpoints: ENDPOINTS });
      const white = await api.seed.repertoire('white');
      const view = renderBuilder(white.id, PROMOTION_LINE);

      await screen.findByRole('heading', { name: /^Choose a response to/ });
      playOnBoard('b7', 'a8');
      const picker = await screen.findByRole('dialog', { name: 'Choose promotion piece' });
      await view.user.click(within(picker).getByRole('button', { name: 'knight' }));

      await waitFor(() =>
        expect(bodies(api.requestsTo('POST', MOVES))).toEqual([{ line: [...parseMoves(PROMOTION_LINE), 'b7a8n'] }]),
      );
    });

    it('should save nothing if the promotion is cancelled', async () => {
      const api = await inProcessApi({ endpoints: ENDPOINTS });
      const white = await api.seed.repertoire('white');
      const view = renderBuilder(white.id, PROMOTION_LINE);

      await screen.findByRole('heading', { name: /^Choose a response to/ });
      playOnBoard('b7', 'a8');
      await screen.findByRole('dialog', { name: 'Choose promotion piece' });
      await view.user.click(screen.getByRole('presentation'));

      expect({
        picker: screen.queryByRole('dialog', { name: 'Choose promotion piece' }),
        saves: api.requestsTo('POST', MOVES),
      }).toEqual({ picker: null, saves: [] });
    });

    it('should tell the user if a move could not be saved', async () => {
      const api = await inProcessApi({ endpoints: ENDPOINTS, recorded: true });
      const white = await api.seed.repertoire('white');
      api.failRoute('POST', MOVES, 500, { error: 'Disk full' });
      const view = renderBuilder(white.id);

      await view.user.click(await candidateButton('d4'));

      await screen.findByText('Could not save the move: Disk full');
      expect(bodies(api.requestsTo('POST', MOVES))).toEqual([{ line: ['d2d4'] }]);
    });

    it('should continue down a saved line', async () => {
      const api = await inProcessApi({ endpoints: ENDPOINTS, recorded: true });
      const white = await api.seed.repertoire('white');
      await api.seed.line(white.id, '1.e4 e5 2.Nf3 Nc6 3.Bc4');
      const view = renderBuilder(white.id, '1.e4 e5');

      await view.user.click(within(await savedMoveCard('2.Nf3')).getByRole('button', { name: /Continue/ }));

      // Nc6 is answered by 3.Bc4, so the most likely unanswered reply is played
      await waitFor(() => expect(lineOf(view)).toBe('e2e4,e7e5,g1f3,d7d6'));
      expect(api.requestsTo('POST', MOVES)).toEqual([]);
    });

    it('should go to the biggest gap', async () => {
      const api = await inProcessApi({ endpoints: ENDPOINTS, recorded: true });
      const white = await api.seed.repertoire('white');
      await api.seed.line(white.id, '1.e4 e5 2.Nf3');
      const view = renderBuilder(white.id);

      await view.user.click(await screen.findByRole('button', { name: /Go to your biggest gap/ }));

      await screen.findByText('This position is a gap');
      expect({
        line: lineOf(view),
        biggestGap: screen.queryByRole('button', { name: /Go to your biggest gap/ }),
      }).toEqual({ line: 'e2e4,e7e5,g1f3,b8c6', biggestGap: null });
    });

    it('should open autofill for the current gap', async () => {
      const api = await inProcessApi({ endpoints: ENDPOINTS, recorded: true });
      const white = await api.seed.repertoire('white');
      const view = renderBuilder(white.id);

      await view.user.click(await screen.findByRole('button', { name: 'Autofill this gap' }));

      await screen.findByRole('dialog', { name: 'Autofill this gap' });
      expect(screen.getByText(/^Pick moves for you/).textContent).toBe(
        'Pick moves for you from the start until the lines become rare. You can remove autofilled moves later.',
      );
    });
  });

  describe('replacing a saved move', () => {
    it('should replace the saved move and everything after it', async () => {
      const api = await inProcessApi({ endpoints: ENDPOINTS, recorded: true });
      const white = await api.seed.repertoire('white');
      await api.seed.line(white.id, '1.e4 e5 2.Nf3 Nc6 3.Bc4');
      const view = renderBuilder(white.id, '1.e4 e5');

      await view.user.click(await candidateButton('Bc4'));
      const dialog = await screen.findByRole('dialog', { name: 'Replace your move with 2.Bc4?' });
      const replaced = within(dialog).getByRole('list', { name: 'Lines that would be replaced' }).textContent;
      await view.user.click(within(dialog).getByRole('button', { name: 'Replace 2.Nf3' }));

      await screen.findByText('Replaced 2.Nf3 with 2.Bc4');
      expect({
        replaced,
        saves: bodies(api.requestsTo('POST', MOVES)),
        removes: bodies(api.requestsTo('DELETE', MOVES)),
      }).toEqual({
        replaced: '2.Nf3 Nc6 3.Bc42 saved moves from here on will be removed (all branches)Replace 2.Nf3',
        saves: [{ line: ['e2e4', 'e7e5', 'f1c4'] }],
        removes: [{ epd: epdAfterLine(parseMoves('1.e4 e5')), uci: 'g1f3' }],
      });
    });

    it('should keep both moves when adding an alternative', async () => {
      const api = await inProcessApi({ endpoints: ENDPOINTS, recorded: true });
      const white = await api.seed.repertoire('white');
      await api.seed.line(white.id, '1.e4 e5 2.Nf3');
      const view = renderBuilder(white.id, '1.e4 e5');

      await view.user.click(await candidateButton('Bc4'));
      await view.user.click(await screen.findByRole('button', { name: 'Keep both (add alternative)' }));
      await view.user.click(await screen.findByRole('button', { name: 'Previous move (←)' }));
      await savedMoveCard('2.Bc4');

      expect({
        section: screen.queryByText('Your moves') !== null,
        kept: screen.queryByRole('button', { name: /^2\.Nf3/ }) !== null,
        saves: bodies(api.requestsTo('POST', MOVES)),
        removes: api.requestsTo('DELETE', MOVES),
      }).toEqual({ section: true, kept: true, saves: [{ line: ['e2e4', 'e7e5', 'f1c4'] }], removes: [] });
    });

    it('should change nothing if replacing is cancelled', async () => {
      const api = await inProcessApi({ endpoints: ENDPOINTS, recorded: true });
      const white = await api.seed.repertoire('white');
      await api.seed.line(white.id, '1.e4 e5 2.Nf3');
      const view = renderBuilder(white.id, '1.e4 e5');

      await view.user.click(await candidateButton('Bc4'));
      await view.user.click(await screen.findByRole('button', { name: 'Cancel' }));

      expect({
        dialog: screen.queryByRole('dialog'),
        line: lineOf(view),
        requests: [...api.requestsTo('POST', MOVES), ...api.requestsTo('DELETE', MOVES)],
      }).toEqual({ dialog: null, line: 'e2e4,e7e5', requests: [] });
    });

    it('should keep the old move if saving the new one fails', async () => {
      const api = await inProcessApi({ endpoints: ENDPOINTS, recorded: true });
      const white = await api.seed.repertoire('white');
      await api.seed.line(white.id, '1.e4 e5 2.Nf3');
      api.failRoute('POST', MOVES, 500, { error: 'Disk full' });
      const view = renderBuilder(white.id, '1.e4 e5');

      await view.user.click(await candidateButton('Bc4'));
      await view.user.click(await screen.findByRole('button', { name: 'Replace 2.Nf3' }));

      await screen.findByText('Could not replace the move: Disk full');
      expect({ line: lineOf(view), removes: api.requestsTo('DELETE', MOVES) }).toEqual({
        line: 'e2e4,e7e5',
        removes: [],
      });
    });

    it('should tell the user if the old move could not be removed', async () => {
      const api = await inProcessApi({ endpoints: ENDPOINTS, recorded: true });
      const white = await api.seed.repertoire('white');
      await api.seed.line(white.id, '1.e4 e5 2.Nf3');
      api.failRoute('DELETE', MOVES, 500, { error: 'Locked' });
      const view = renderBuilder(white.id, '1.e4 e5');

      await view.user.click(await candidateButton('Bc4'));
      await view.user.click(await screen.findByRole('button', { name: 'Replace 2.Nf3' }));

      await screen.findByText('Saved 2.Bc4 but could not remove 2.Nf3: Locked');
      expect(bodies(api.requestsTo('POST', MOVES))).toEqual([{ line: ['e2e4', 'e7e5', 'f1c4'] }]);
    });
  });

  describe('saved moves', () => {
    it('should remove a saved move and restore it on undo', async () => {
      const api = await inProcessApi({ endpoints: ENDPOINTS, recorded: true });
      const white = await api.seed.repertoire('white');
      await api.seed.line(white.id, '1.e4 e5 2.Nf3');
      const view = renderBuilder(white.id, '1.e4 e5');

      await view.user.click(within(await savedMoveCard('2.Nf3')).getByRole('button', { name: 'Remove' }));
      await screen.findByText('Removed Nf3');
      await waitFor(() => expect(screen.queryByText('This position is a gap')).not.toBeNull());
      await view.user.click(screen.getByRole('button', { name: 'Undo' }));
      await savedMoveCard('2.Nf3');

      expect({
        gap: screen.queryByText('This position is a gap'),
        removes: bodies(api.requestsTo('DELETE', MOVES)),
        restores: bodies(api.requestsTo('POST', '/api/repertoires/:id/moves/restore')),
      }).toEqual({
        gap: null,
        removes: [{ epd: epdAfterLine(parseMoves('1.e4 e5')), uci: 'g1f3' }],
        restores: [{ token: expect.any(String) }],
      });
    });

    it('should say how many later moves were removed with a saved move', async () => {
      const api = await inProcessApi({ endpoints: ENDPOINTS, recorded: true });
      const white = await api.seed.repertoire('white');
      await api.seed.line(white.id, '1.e4 e5 2.Nf3 Nc6 3.Bc4');
      const view = renderBuilder(white.id, '1.e4 e5');

      await view.user.click(within(await savedMoveCard('2.Nf3')).getByRole('button', { name: 'Remove' }));

      await screen.findByText('Removed Nf3 and 2 moves after it');
      expect(bodies(api.requestsTo('DELETE', MOVES))).toEqual([
        { epd: epdAfterLine(parseMoves('1.e4 e5')), uci: 'g1f3' },
      ]);
    });

    it('should tell the user if a move could not be removed', async () => {
      const api = await inProcessApi({ endpoints: ENDPOINTS, recorded: true });
      const white = await api.seed.repertoire('white');
      await api.seed.line(white.id, '1.e4 e5 2.Nf3');
      api.failRoute('DELETE', MOVES, 500, { error: 'Locked' });
      const view = renderBuilder(white.id, '1.e4 e5');

      await view.user.click(within(await savedMoveCard('2.Nf3')).getByRole('button', { name: 'Remove' }));

      await screen.findByText('Locked');
      expect((await savedMoveCard('2.Nf3')).textContent).toBe('2.Nf3ContinueAdd noteDisableRemove');
    });

    it('should disable and enable a saved move', async () => {
      const api = await inProcessApi({ endpoints: ENDPOINTS, recorded: true });
      const white = await api.seed.repertoire('white');
      await api.seed.line(white.id, '1.e4 e5 2.Nf3');
      const view = renderBuilder(white.id, '1.e4 e5');

      await view.user.click(within(await savedMoveCard('2.Nf3')).getByRole('button', { name: 'Disable' }));
      const disabled = await screen.findByText('Disabled');
      await view.user.click(within(await savedMoveCard('2.Nf3')).getByRole('button', { name: 'Enable' }));

      await waitFor(() => expect(screen.queryByText('Disabled')).toBeNull());
      const position = { epd: epdAfterLine(parseMoves('1.e4 e5')), uci: 'g1f3' };
      expect({ disabled: disabled.textContent, patches: bodies(api.requestsTo('PATCH', MOVES)) }).toEqual({
        disabled: 'Disabled',
        patches: [
          { ...position, disabled: true },
          { ...position, disabled: false },
        ],
      });
    });

    it('should tell the user if a move could not be disabled', async () => {
      const api = await inProcessApi({ endpoints: ENDPOINTS, recorded: true });
      const white = await api.seed.repertoire('white');
      await api.seed.line(white.id, '1.e4 e5 2.Nf3');
      api.failRoute('PATCH', MOVES, 500, { error: 'Locked' });
      const view = renderBuilder(white.id, '1.e4 e5');

      await view.user.click(within(await savedMoveCard('2.Nf3')).getByRole('button', { name: 'Disable' }));

      await screen.findByText('Locked');
      await waitFor(() => expect(screen.queryByText('Disabled')).toBeNull());
    });

    it('should save, edit and remove a note on a saved move', async () => {
      const api = await inProcessApi({ endpoints: ENDPOINTS, recorded: true });
      const white = await api.seed.repertoire('white');
      await api.seed.line(white.id, '1.e4 e5 2.Nf3');
      const view = renderBuilder(white.id, '1.e4 e5');
      const card = await savedMoveCard('2.Nf3');

      await view.user.click(within(card).getByRole('button', { name: 'Add note' }));
      await view.user.type(screen.getByRole('textbox'), '  Attack e5  ');
      await view.user.click(screen.getByRole('button', { name: 'Save note' }));
      await screen.findByText('Note saved');
      await within(card).findByText('Attack e5');
      const withNote = card.textContent;
      await view.user.click(within(card).getByRole('button', { name: 'Edit note' }));
      await view.user.clear(screen.getByRole('textbox'));
      await view.user.keyboard('{Control>}{Enter}{/Control}');
      await screen.findByText('Note removed');

      expect({
        withNote,
        withoutNote: card.textContent,
        notes: bodies(api.requestsTo('PUT', '/api/repertoires/:id/notes')),
      }).toEqual({
        withNote: '2.Nf3ContinueAttack e5Edit noteDisableRemove',
        withoutNote: '2.Nf3ContinueAdd noteDisableRemove',
        notes: [
          { epd: epdAfterLine(parseMoves('1.e4 e5')), uci: 'g1f3', text: 'Attack e5' },
          { epd: epdAfterLine(parseMoves('1.e4 e5')), uci: 'g1f3', text: '' },
        ],
      });
    });

    it('should discard a note draft on Escape without leaving the builder', async () => {
      const api = await inProcessApi({ endpoints: ENDPOINTS, recorded: true });
      const white = await api.seed.repertoire('white');
      await api.seed.line(white.id, '1.e4 e5 2.Nf3');
      const view = renderBuilder(white.id, '1.e4 e5');
      const card = await savedMoveCard('2.Nf3');

      await view.user.click(within(card).getByRole('button', { name: 'Add note' }));
      await view.user.type(screen.getByRole('textbox'), 'draft');
      await view.user.keyboard('{Escape}');

      expect({
        editor: screen.queryByRole('textbox'),
        path: view.location().pathname,
        notes: api.requestsTo('PUT', '/api/repertoires/:id/notes'),
      }).toEqual({ editor: null, path: routes.build(white.id), notes: [] });
    });

    it('should tell the user if a note could not be saved', async () => {
      const api = await inProcessApi({ endpoints: ENDPOINTS, recorded: true });
      const white = await api.seed.repertoire('white');
      await api.seed.line(white.id, '1.e4 e5 2.Nf3');
      api.failRoute('PUT', '/api/repertoires/:id/notes', 500, { error: 'Database is locked' });
      const view = renderBuilder(white.id, '1.e4 e5');
      const card = await savedMoveCard('2.Nf3');

      await view.user.click(within(card).getByRole('button', { name: 'Add note' }));
      await view.user.type(screen.getByRole('textbox'), 'Attack e5');
      await view.user.click(screen.getByRole('button', { name: 'Save note' }));

      await screen.findByText('Database is locked');
      expect(bodies(api.requestsTo('PUT', '/api/repertoires/:id/notes'))).toEqual([
        { epd: epdAfterLine(parseMoves('1.e4 e5')), uci: 'g1f3', text: 'Attack e5' },
      ]);
    });
  });

  describe('navigation', () => {
    it('should step back and forward along the line with the keyboard and buttons', async () => {
      const api = await inProcessApi({ endpoints: ENDPOINTS, recorded: true });
      const white = await api.seed.repertoire('white');
      const view = renderBuilder(white.id, '1.e4 e5 2.Nf3');

      await screen.findByRole('list', { name: 'Opponent replies' });
      await view.user.keyboard('{ArrowLeft}{ArrowLeft}');
      const back = lineOf(view);
      const moves = within(screen.getByRole('list', { name: 'Moves' })).getAllByRole('button');
      await view.user.click(screen.getByRole('button', { name: 'Next move (→)' }));
      const forward = lineOf(view);
      await view.user.click(within(screen.getByRole('list', { name: 'Moves' })).getByRole('button', { name: 'Nf3' }));
      const clicked = lineOf(view);
      await view.user.keyboard('{Home}');
      const start = lineOf(view);
      await view.user.keyboard('{End}');

      expect({
        back,
        trail: moves.map((move) => move.textContent),
        forward,
        clicked,
        start,
        end: lineOf(view),
      }).toEqual({
        back: 'e2e4',
        trail: ['e4', 'e5', 'Nf3'],
        forward: 'e2e4,e7e5',
        clicked: 'e2e4,e7e5,g1f3',
        start: '',
        end: 'e2e4,e7e5,g1f3',
      });
    });

    it('should not step along the line with the arrow keys while the user types a note', async () => {
      const api = await inProcessApi({ endpoints: ENDPOINTS, recorded: true });
      const white = await api.seed.repertoire('white');
      await api.seed.line(white.id, '1.e4 e5 2.Nf3');
      const view = renderBuilder(white.id, '1.e4 e5');

      await view.user.click(within(await savedMoveCard('2.Nf3')).getByRole('button', { name: 'Add note' }));
      await view.user.type(screen.getByRole('textbox'), 'Nf3{ArrowLeft}{Home}');

      expect({ line: lineOf(view), draft: (screen.getByRole('textbox') as HTMLTextAreaElement).value }).toEqual({
        line: 'e2e4,e7e5',
        draft: 'Nf3',
      });
    });

    it('should not step along the line while the user decides whether to replace a move', async () => {
      const api = await inProcessApi({ endpoints: ENDPOINTS, recorded: true });
      const white = await api.seed.repertoire('white');
      await api.seed.line(white.id, '1.e4 e5 2.Nf3');
      const view = renderBuilder(white.id, '1.e4 e5');

      await view.user.click(await candidateButton('Bc4'));
      await screen.findByRole('dialog', { name: 'Replace your move with 2.Bc4?' });
      await view.user.keyboard('{ArrowLeft}{Home}');

      expect(lineOf(view)).toBe('e2e4,e7e5');
    });

    it('should not step back from the initial position', async () => {
      const api = await inProcessApi({ endpoints: ENDPOINTS, recorded: true });
      const white = await api.seed.repertoire('white');
      renderBuilder(white.id);

      await screen.findByRole('list', { name: 'Candidate moves' });

      expect({
        previous: (screen.getByRole('button', { name: 'Previous move (←)' }) as HTMLButtonElement).disabled,
        next: (screen.getByRole('button', { name: 'Next move (→)' }) as HTMLButtonElement).disabled,
        moves: screen.getByText('Starting position').textContent,
      }).toEqual({ previous: true, next: true, moves: 'Starting position' });
    });

    it('should step forward into the saved move', async () => {
      const api = await inProcessApi({ endpoints: ENDPOINTS, recorded: true });
      const white = await api.seed.repertoire('white');
      await api.seed.line(white.id, '1.e4 e5 2.Nf3 Nc6 3.Bc4');
      const view = renderBuilder(white.id, '1.e4 e5');

      await savedMoveCard('2.Nf3');
      await view.user.keyboard('{ArrowRight}');

      await waitFor(() => expect(lineOf(view)).toBe('e2e4,e7e5,g1f3,d7d6'));
    });

    it('should go back to the repertoire on Escape', async () => {
      const api = await inProcessApi({ endpoints: ENDPOINTS, recorded: true });
      const white = await api.seed.repertoire('white');
      const view = renderBuilder(white.id);

      await screen.findByRole('list', { name: 'Candidate moves' });
      await view.user.keyboard('{Escape}');

      await screen.findByText('Repertoire overview');
      expect(view.location().pathname).toBe(routes.repertoire(white.id));
    });
  });

  describe('tools', () => {
    it('should show popularity instead of stats and remember the choice', async () => {
      const api = await inProcessApi({ endpoints: ENDPOINTS, recorded: true });
      const white = await api.seed.repertoire('white');
      const view = renderBuilder(white.id);

      await view.user.click(await screen.findByRole('switch', { name: 'Stats' }));
      const first = (await candidateButton('e4')).textContent;
      view.unmount();
      renderBuilder(white.id);

      expect({ first, remembered: (await screen.findByRole('switch', { name: 'Stats' })).ariaChecked }).toEqual({
        first: "e4King's Pawn Game64%",
        remembered: 'false',
      });
    });

    it('should list the typical plans of the position', async () => {
      const api = await inProcessApi({ endpoints: ENDPOINTS, recorded: true });
      const white = await api.seed.repertoire('white');
      const view = renderBuilder(white.id);

      await view.user.click(await screen.findByRole('button', { name: 'Plans' }));
      const plans = await screen.findByRole('list', { name: 'Typical plans' });

      expect({
        first: within(plans).getAllByRole('listitem')[0]?.textContent,
        emphasis: within(plans).getAllByRole('strong')[2]?.textContent,
        pressed: screen.getByRole('button', { name: 'Plans' }).getAttribute('aria-pressed'),
      }).toEqual({ first: 'A common pawn move is e4', emphasis: 'develops to f3', pressed: 'true' });
    });

    it('should say when there are no typical plans', async () => {
      const api = await inProcessApi({ endpoints: ENDPOINTS });
      const white = await api.seed.repertoire('white');
      api.overrideRoute('GET', '/api/positions/plans', () => Response.json({ plans: [], pending: false }));
      const view = renderBuilder(white.id);

      await view.user.click(await screen.findByRole('button', { name: 'Plans' }));

      await screen.findByText('No typical plans for white from master games here.');
      expect(screen.queryByRole('list', { name: 'Typical plans' })).toBeNull();
    });

    it('should hide the evaluation bar when the engine is turned off', async () => {
      const api = await inProcessApi({ endpoints: ENDPOINTS, recorded: true });
      const white = await api.seed.repertoire('white');
      const view = renderBuilder(white.id);

      await view.user.click(await screen.findByRole('button', { name: 'Engine' }));

      expect(screen.queryByRole('meter', { name: 'Engine evaluation' })).toBeNull();
    });

    it('should open the model games of the position', async () => {
      const api = await inProcessApi({ endpoints: ENDPOINTS, recorded: true });
      const white = await api.seed.repertoire('white');
      const view = renderBuilder(white.id);

      await view.user.click(await screen.findByRole('button', { name: 'Model games' }));

      const dialog = await screen.findByRole('dialog', { name: 'Model games' });
      expect(dialog.textContent).toBe('Model gamesMaster games that reached this position');
    });

    it('should link to the lichess analysis of the position', async () => {
      const api = await inProcessApi({ endpoints: ENDPOINTS, recorded: true });
      const white = await api.seed.repertoire('white');
      renderBuilder(white.id, '1.e4');

      expect((await screen.findByRole('link', { name: 'Analyze' })).getAttribute('href')).toBe(
        'https://lichess.org/analysis/standard/rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR_b_KQkq_-_0_1',
      );
    });

    it('should prefetch the position after a hovered candidate', async () => {
      const api = await inProcessApi({ endpoints: ENDPOINTS, recorded: true });
      const white = await api.seed.repertoire('white');
      const view = renderBuilder(white.id);

      await view.user.hover(await candidateButton('d4'));

      await waitFor(() =>
        expect(api.requestsTo('GET', '/api/positions/report').map((request) => request.query)).toContain(
          `repertoireId=${white.id}&line=d2d4`,
        ),
      );
    });
  });
});

/** White wins the e5 pawn: +1.8 for White once evaluated. */
const NXE5_LINE = '1.e4 e5 2.Nf3 f6 3.Nxe5';

/** Band games after 3.Nxe5: 3…fxe5 and 3…Qe7. */
function nxe5Replies() {
  return {
    results: { white: 900, draws: 100, black: 500 },
    moves: [
      { uci: 'f6e5' as Uci, san: 'fxe5' as San, results: { white: 600, draws: 50, black: 350 } },
      { uci: 'd8e7' as Uci, san: 'Qe7' as San, results: { white: 300, draws: 50, black: 150 } },
    ],
    topGames: [],
  };
}

function epdAfter(moves: string): Epd {
  const epd = epdAfterLine(parseMoves(moves));
  if (!epd) throw new Error(`illegal line ${moves}`);
  return epd;
}

/** Pawn on b7 able to capture on a8 and promote. */
const PROMOTION_LINE = '1.e4 d5 2.exd5 c6 3.dxc6 Nf6 4.cxb7 Nbd7';

function renderBuilder(repertoireId: string, moves = ''): RenderedScreen {
  return renderScreen(<BuilderScreen />, {
    route: routes.build(repertoireId, moves ? parseMoves(moves) : []),
    path: PATH,
    routes: { '/repertoires/:id': <p>Repertoire overview</p> },
  });
}

function lineOf(view: RenderedScreen): string {
  return new URLSearchParams(view.location().search).get('line') ?? '';
}

function bodies(requests: readonly { body: unknown }[]): unknown[] {
  return requests.map((request) => request.body);
}

async function candidateButton(san: string): Promise<HTMLElement> {
  const list = await screen.findByRole('list', { name: 'Candidate moves' });
  return within(list).getByRole('button', { name: new RegExp(`^${san}${SAN_END}`) });
}

async function replyButton(san: string): Promise<HTMLElement> {
  const list = await screen.findByRole('list', { name: 'Opponent replies' });
  return within(list).getByRole('button', { name: new RegExp(`^\\d+%${san}${SAN_END}`) });
}

/** a SAN is followed by the opening name or the stats, never by more SAN characters */
const SAN_END = '(?![a-h1-8x=+#])';
const SAN_PREFIX = /^(O-O-O|O-O|[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](=[QRBN])?[+#]?)/;

function candidateSans(): string[] {
  return within(screen.getByRole('list', { name: 'Candidate moves' }))
    .getAllByRole('button')
    .map((button) => SAN_PREFIX.exec(button.textContent)?.[0] ?? '');
}

/** The saved-move card whose label is `label` (e.g. `2.Nf3`). */
async function savedMoveCard(label: string): Promise<HTMLElement> {
  const main = await screen.findByRole('button', { name: new RegExp(`^${label.replace('.', '\\.')}`) });
  const card = main.parentElement;
  if (!card) throw new Error(`no card for ${label}`);
  return card;
}
