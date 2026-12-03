import { screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeOpeningBook } from '@chessbook/server/testing/fake-opening-book';
import { setSoundEnabled } from '../adapters/sounds';
import { routes } from '../routes';
import { boardGestures, playOnBoard } from '../test-support/board';
import { installFakeAudio, uninstallFakeAudio } from '../test-support/fake-audio-context';
import { runFakeTime, useFakeTime } from '../test-support/fake-time';
import { inProcessApi, type InProcessApi, type RecordedRequest } from '../test-support/in-process-api';
import { renderScreen, type RenderedScreen } from '../test-support/render';
import { PracticeScreen } from './practice-screen';

const ENDPOINTS = [
  'GET /api/practice/overview',
  'GET /api/practice/sessions/:id',
  'GET /api/repertoires',
  'GET /api/settings',
  'GET /sounds/:file',
  'PATCH /api/settings',
  'POST /api/practice/sessions',
  'POST /api/practice/sessions/:id/answers',
  'POST /api/practice/sessions/:id/hint',
];

const ITALIAN = '1.e4 e5 2.Nf3 Nc6 3.Bc4';
const AFTER_E4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq -';
const DAY_MS = 24 * 60 * 60 * 1000;
const FIRST_PROMPT = 'Play your first move on the board.';
const NEXT_PROMPT = 'Play the correct move on the board.';

describe('PracticeScreen', () => {
  beforeEach(() => {
    useFakeTime();
    boardGestures();
  });

  it('should ask the first due move and jump to the next one when the user plays it', async () => {
    const { api, repertoireId } = await italian();
    const view = openPractice({ repertoireId });

    await screen.findByText(FIRST_PROMPT);
    expect(counters()).toBe('3 due · 0 correct · 0 wrong');
    await play('e2e4');

    expect({
      counters: counters(),
      moves: movesShown(),
      prompt: screen.queryByText(NEXT_PROMPT) !== null,
      answers: bodies(api.requestsTo('POST', '/api/practice/sessions/:id/answers')),
      url: view.location().search,
    }).toEqual({
      counters: '2 due · 1 correct · 0 wrong',
      moves: ['1.e4e5', '2.＿'],
      prompt: true,
      answers: [{ uci: 'e2e4' }],
      url: `?repertoireId=${repertoireId}&session=id-7`,
    });
  });

  it('should take back a wrong move, ask again and count it as wrong', async () => {
    const { api, repertoireId } = await italian();
    openPractice({ repertoireId });
    await promptShown();

    await play('d2d4');

    expect({
      status: screen.queryByText('That’s not your repertoire move. Try again.') !== null,
      counters: counters(),
      moves: movesShown(),
    }).toEqual({ status: true, counters: '3 due · 0 correct · 1 wrong', moves: ['1.＿'] });

    await play('e2e4');

    expect({
      counters: counters(),
      moves: movesShown(),
      answers: bodies(api.requestsTo('POST', '/api/practice/sessions/:id/answers')),
    }).toEqual({
      counters: '3 due · 1 correct · 1 wrong',
      moves: ['1.e4e5', '2.＿'],
      answers: [{ uci: 'd2d4' }, { uci: 'e2e4' }],
    });
  });

  it('should show a summary with the session counts when every due move is answered', async () => {
    const { repertoireId } = await italian();
    openPractice({ repertoireId });
    await promptShown();

    await play('d2d4');
    await play('e2e4');
    await play('g1f3');
    await play('f1c4');
    await play('e2e4');

    await screen.findByRole('heading', { name: 'Practice complete!' });
    expect(summaryLines()).toEqual([
      'You practiced 3 moves.',
      'You got 2 moves right on the first try (67%).',
      'Your next practice will be due in 2 days.',
    ]);
  });

  it('should play the opponent replies and ask every move of the line in complete-lines mode', async () => {
    const { api, repertoireId } = await italian();
    openPractice({ repertoireId, mode: 'lines-every-time' });
    await promptShown();

    await play('e2e4');
    expect(movesShown()).toEqual(['1.e4e5', '2.＿']);
    await play('g1f3');
    expect(movesShown()).toEqual(['1.e4e5', '2.Nf3Nc6', '3.＿']);
    await play('f1c4');

    await screen.findByRole('heading', { name: 'Practice complete!' });
    expect(bodies(api.requestsTo('POST', '/api/practice/sessions'))).toEqual([
      { repertoireId, mode: 'lines-every-time' },
    ]);
  });

  it('should play the moves already answered for the user when each move is asked once per session', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    await api.seed.settings({ onboarded: true });
    const white = await api.seed.repertoire('white', 'Open games');
    await api.seed.line(white.id, ITALIAN);
    await api.seed.line(white.id, '1.e4 e5 2.Nf3 Nf6 3.Nxe5');
    openPractice({ repertoireId: white.id, mode: 'lines-once-per-session' });
    await promptShown();

    await play('e2e4');
    await play('g1f3');
    await play('f1c4');

    expect({ moves: movesShown(), counters: counters() }).toEqual({
      moves: ['1.e4e5', '2.Nf3Nf6', '3.＿'],
      counters: '1 due · 3 correct · 0 wrong',
    });
  });

  it('should restart in the mode the user picks and remember it', async () => {
    const { api, repertoireId } = await italian();
    const view = openPractice({ repertoireId });
    await promptShown();

    await click(screen.getByRole('radio', { name: 'Complete lines' }));
    await screen.findByText('Play every move of a line from move one, like in a game.');
    await click(screen.getByRole('switch', { name: /Ask each move once per session/ }));
    await screen.findByRole('switch', { name: /Ask each move once per session/, checked: true });

    expect({
      url: view.location().search,
      sessions: bodies(api.requestsTo('POST', '/api/practice/sessions')),
      settings: bodies(api.requestsTo('PATCH', '/api/settings')),
    }).toEqual({
      url: `?repertoireId=${repertoireId}&mode=lines-once-per-session&session=id-9`,
      sessions: [
        { repertoireId, mode: 'individual' },
        { repertoireId, mode: 'lines-every-time' },
        { repertoireId, mode: 'lines-once-per-session' },
      ],
      settings: [{ practiceMode: 'lines-every-time' }, { practiceMode: 'lines-once-per-session' }],
    });
  });

  it('should hide the mode choice once the user has answered', async () => {
    const { repertoireId } = await italian();
    openPractice({ repertoireId });
    await promptShown();

    await play('e2e4');

    expect(screen.queryByRole('radiogroup', { name: 'Practice mode' })).toBeNull();
  });

  it('should give the opening as a first hint and the move as a second one', async () => {
    const { repertoireId } = await italian({ openingBook: { [AFTER_E4]: { eco: 'B00', name: 'King’s Pawn Game' } } });
    openPractice({ repertoireId });
    await promptShown();

    await click(screen.getByRole('button', { name: /give me a hint/ }));
    expect((await screen.findByRole('note')).textContent).toBe('King’s Pawn Game');

    await type('h');
    await screen.findByText('e4');

    expect({
      hint: screen.getByRole('note').textContent,
      button: screen.getByRole('button', { name: /Play the move shown/ }).hasAttribute('disabled'),
    }).toEqual({ hint: 'Play e4King’s Pawn Game', button: true });
  });

  it('should ask a revealed move again at the end without counting it as right on the first try', async () => {
    const { repertoireId } = await italian();
    openPractice({ repertoireId });
    await promptShown();

    await revealMove();
    await play('e2e4');
    await play('g1f3');
    await play('f1c4');
    expect({ moves: movesShown(), counters: counters() }).toEqual({
      moves: ['1.＿'],
      counters: '1 due · 3 correct · 0 wrong',
    });
    await play('e2e4');

    await screen.findByRole('heading', { name: 'Practice complete!' });
    expect(summaryLines().slice(0, 2)).toEqual([
      'You practiced 3 moves.',
      'You got 2 moves right on the first try (67%).',
    ]);
  });

  it('should keep the wrong attempts when an interrupted session is resumed', async () => {
    const { api, repertoireId } = await italian();
    const first = openPractice({ repertoireId });
    await promptShown();
    await play('d2d4');
    const resumeAt = currentUrl(first);
    first.unmount();

    openPractice(undefined, resumeAt);
    await promptShown();

    expect({
      counters: counters(),
      started: bodies(api.requestsTo('POST', '/api/practice/sessions')),
      resumed: api.requestsTo('GET', '/api/practice/sessions/:id').map((request) => request.path),
    }).toEqual({
      counters: '3 due · 0 correct · 1 wrong',
      started: [{ repertoireId, mode: 'individual' }],
      resumed: ['/api/practice/sessions/id-7'],
    });
  });

  it('should show the revealed move again when a session is resumed', async () => {
    const { repertoireId } = await italian();
    const first = openPractice({ repertoireId });
    await promptShown();
    await revealMove();
    const resumeAt = currentUrl(first);
    first.unmount();

    openPractice(undefined, resumeAt);

    expect((await screen.findByRole('note')).textContent).toBe('Play e4No opening name for this move');
  });

  it('should ask nothing until the session has started', async () => {
    const { api, repertoireId } = await italian();
    const release = api.delayRoute('POST', '/api/practice/sessions');
    openPractice({ repertoireId });
    await screen.findByRole('button', { name: 'Back' });

    expect({
      prompt: screen.queryByText(FIRST_PROMPT),
      hint: screen.queryByRole('button', { name: /give me a hint/ }),
      moves: movesShown(),
    }).toEqual({ prompt: null, hint: null, moves: [] });

    release();
    await promptShown();

    expect(counters()).toBe('3 due · 0 correct · 0 wrong');
  });

  it('should say there is nothing to practice when no moves were added', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    await api.seed.settings({ onboarded: true });
    openPractice();

    expect({
      heading: (await screen.findByRole('heading', { name: /caught up/ })).textContent,
      detail: screen.queryByText('There are no moves to practice yet. Add moves to a repertoire first.') !== null,
    }).toEqual({ heading: 'You’re all caught up', detail: true });
  });

  it('should say when the next practice is due once every move was practiced', async () => {
    const { repertoireId } = await italian();
    const first = openPractice({ repertoireId, mode: 'lines-every-time' });
    await practiceItalianLine();
    first.unmount();

    openPractice({ repertoireId });

    expect((await screen.findByText(/^Nothing is due right now/)).textContent).toBe(
      'Nothing is due right now. Your next practice will be due in 3 days.',
    );
  });

  it('should ask the moves again once they are due', async () => {
    const { api, repertoireId } = await italian();
    const first = openPractice({ repertoireId, mode: 'lines-every-time' });
    await practiceItalianLine();
    first.unmount();
    api.server.clock.advance(3 * DAY_MS);
    vi.setSystemTime(api.server.clock.now());

    openPractice({ repertoireId });

    await screen.findByText(FIRST_PROMPT);
    expect(counters()).toBe('3 due · 0 correct · 0 wrong');
  });

  it('should cap the session at the daily goal and offer to keep practicing', async () => {
    const { api, repertoireId } = await italian({ settings: { dailyGoal: 2 } });
    const view = openPractice({ repertoireId });
    await promptShown();
    expect(counters()).toBe('2 due · 0 correct · 0 wrong');
    await play('e2e4');
    await play('g1f3');
    await screen.findByRole('heading', { name: 'Practice complete!' });

    await click(screen.getByRole('button', { name: 'Keep practicing' }));
    await screen.findByText(NEXT_PROMPT);
    await runFakeTime();

    expect({
      counters: counters(),
      moves: movesShown(),
      sessions: bodies(api.requestsTo('POST', '/api/practice/sessions')),
      url: view.location().search,
    }).toEqual({
      counters: '1 due · 0 correct · 0 wrong',
      moves: ['1.e4e5', '2.Nf3Nc6', '3.＿'],
      sessions: [
        { repertoireId, mode: 'individual' },
        { repertoireId, mode: 'individual', all: true },
      ],
      url: `?repertoireId=${repertoireId}&all=true&session=id-8`,
    });
  });

  it('should say the daily goal is reached when more moves are due', async () => {
    const { repertoireId } = await italian({ settings: { dailyGoal: 2 } });
    const first = openPractice({ repertoireId });
    await promptShown();
    await play('e2e4');
    await play('g1f3');
    await screen.findByRole('heading', { name: 'Practice complete!' });
    first.unmount();

    openPractice({ repertoireId });

    expect({
      heading: (await screen.findByRole('heading', { name: /goal reached/ })).textContent,
      keepPracticing: screen.queryByRole('button', { name: 'Keep practicing' }) !== null,
    }).toEqual({ heading: 'Daily goal reached', keepPracticing: true });
  });

  it('should practice every repertoire when none is chosen', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    await api.seed.settings({ onboarded: true });
    const black = await api.seed.repertoire('black', 'Sicilian');
    await api.seed.line(black.id, '1.e4 c5');
    const view = openPractice();
    await screen.findByText('Sicilian, from all repertoires');
    await runFakeTime();

    expect({
      prompt: screen.queryByText(FIRST_PROMPT) !== null,
      moves: movesShown(),
      orientation: view.container.querySelector('[data-orientation]')?.getAttribute('data-orientation'),
      started: bodies(api.requestsTo('POST', '/api/practice/sessions')),
    }).toEqual({ prompt: true, moves: ['1.e4＿'], orientation: 'black', started: [{ mode: 'individual' }] });

    await play('c7c5');

    await screen.findByRole('heading', { name: 'Practice complete!' });
    expect(bodies(api.requestsTo('POST', '/api/practice/sessions/:id/answers'))).toEqual([{ uci: 'c7c5' }]);
  });

  it('should wait for the user to continue after each move when pausing is on', async () => {
    const { repertoireId } = await italian({ settings: { pauseAfterMove: 'always' } });
    openPractice({ repertoireId });
    await promptShown();

    await play('e2e4');
    expect({
      status: screen.queryByText('Correct! Take a moment, then continue.') !== null,
      moves: movesShown(),
    }).toEqual({ status: true, moves: ['1.e4'] });

    await click(screen.getByRole('button', { name: /Continue/ }));
    await runFakeTime();

    expect(movesShown()).toEqual(['1.e4e5', '2.＿']);
  });

  it('should pause only after a mistake when pausing after mistakes', async () => {
    const { repertoireId } = await italian({ settings: { pauseAfterMove: 'mistakes' } });
    openPractice({ repertoireId });
    await promptShown();

    await play('e2e4');
    expect(movesShown()).toEqual(['1.e4e5', '2.＿']);
    await play('b1c3');
    await play('g1f3');
    expect(screen.queryByText('Correct! Take a moment, then continue.')).not.toBeNull();

    await type(' ');
    await runFakeTime();

    expect(movesShown()).toEqual(['1.e4e5', '2.Nf3Nc6', '3.＿']);
  });

  it('should offer a new session when the session cannot be started', async () => {
    const { api, repertoireId } = await italian();
    api.failRoute('POST', '/api/practice/sessions', 500, { error: 'Database is locked' }, { times: 1 });
    openPractice({ repertoireId });

    expect({
      heading: (await screen.findByRole('heading', { name: /can’t be opened/ })).textContent,
      error: screen.queryByText('Database is locked') !== null,
    }).toEqual({ heading: 'This practice session can’t be opened', error: true });

    await click(screen.getByRole('button', { name: 'Start a new session' }));

    await screen.findByText(FIRST_PROMPT);
    expect(bodies(api.requestsTo('POST', '/api/practice/sessions'))).toEqual([
      { repertoireId, mode: 'individual' },
      { repertoireId, mode: 'individual' },
    ]);
  });

  it('should say the session cannot be opened when resuming an unknown one', async () => {
    await italian();
    openPractice(undefined, '/practice?session=missing');

    expect((await screen.findByRole('heading', { name: /can’t be opened/ })).textContent).toBe(
      'This practice session can’t be opened',
    );
  });

  it('should keep the prompt and show the error when an answer cannot be saved', async () => {
    const { api, repertoireId } = await italian();
    openPractice({ repertoireId });
    await promptShown();
    api.failRoute('POST', '/api/practice/sessions/:id/answers', 500, { error: 'Disk full' }, { times: 1 });

    await play('e2e4');
    expect({ error: screen.queryByText('Disk full') !== null, counters: counters() }).toEqual({
      error: true,
      counters: '3 due · 0 correct · 0 wrong',
    });

    await play('e2e4');

    expect({ error: screen.queryByText('Disk full'), counters: counters() }).toEqual({
      error: null,
      counters: '2 due · 1 correct · 0 wrong',
    });
  });

  it('should show the error when a hint cannot be loaded', async () => {
    const { api, repertoireId } = await italian();
    openPractice({ repertoireId });
    await promptShown();
    api.failRoute('POST', '/api/practice/sessions/:id/hint', 500, { error: 'Hint unavailable' });

    await click(screen.getByRole('button', { name: /give me a hint/ }));

    await screen.findByText('Hint unavailable');
    expect({
      error: screen.queryByText('Hint unavailable') !== null,
      hintDisabled: screen.getByRole('button', { name: /give me a hint/ }).hasAttribute('disabled'),
    }).toEqual({ error: true, hintDisabled: false });
  });

  it('should leave without asking before the first answer', async () => {
    const { repertoireId } = await italian();
    const view = openPractice({ repertoireId });
    await promptShown();

    await type('{Escape}');

    await screen.findByText('Home');
    expect(view.location().pathname).toBe(routes.home());
  });

  it('should ask before leaving a session in progress', async () => {
    const { repertoireId } = await italian();
    const view = openPractice({ repertoireId });
    await promptShown();
    await play('e2e4');

    await click(screen.getByRole('button', { name: 'Back' }));
    const dialog = await screen.findByRole('dialog', { name: 'Leave practice?' });
    await click(within(dialog).getByRole('button', { name: 'Keep practicing' }));
    expect(screen.queryByRole('dialog')).toBeNull();

    await type('{Escape}');
    await click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Leave' }));

    await screen.findByText('Home');
    expect(view.location().pathname).toBe(routes.home());
  });

  it('should go home from the summary', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    await api.seed.settings({ onboarded: true });
    const view = openPractice();
    await screen.findByRole('heading', { name: 'You’re all caught up' });

    await click(screen.getByRole('button', { name: 'Continue' }));

    await screen.findByText('Home');
    expect(view.location().pathname).toBe(routes.home());
  });
});

describe('PracticeScreen sounds', () => {
  // sounds.ts keeps the first AudioContext it creates, so one fake serves the whole file
  const audio = installFakeAudio();
  beforeEach(() => {
    useFakeTime();
    boardGestures();
    audio.clear();
  });
  afterEach(() => setSoundEnabled(true));
  afterAll(() => uninstallFakeAudio());

  it('should play the sound of each answer and of the finished session', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    await api.seed.settings({ onboarded: true });
    const white = await api.seed.repertoire('white', 'King pawn');
    await api.seed.line(white.id, '1.e4 e5');
    openPractice({ repertoireId: white.id });
    await promptShown();

    await play('d2d4');
    await play('e2e4');
    await play('e2e4');
    await screen.findByRole('heading', { name: 'Practice complete!' });

    expect(feedbackSounds(audio.heard())).toEqual(['wrong', 'correct', 'correct', 'session-complete']);
  });

  it('should stay silent when sound is off in the settings', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    await api.seed.settings({ onboarded: true, sound: false });
    const white = await api.seed.repertoire('white', 'King pawn');
    await api.seed.line(white.id, '1.e4 e5 2.Nf3');
    renderScreen(<PracticeScreen />, {
      route: routes.practice({ repertoireId: white.id }),
      path: '/practice',
      shell: true,
    });
    await promptShown();

    await play('e2e4');
    await play('g1f3');
    await screen.findByRole('heading', { name: 'Practice complete!' });

    expect(audio.heard()).toEqual([]);
  });
});

function feedbackSounds(heard: readonly string[]): string[] {
  return heard.filter((sound) => ['correct', 'wrong', 'session-complete'].includes(sound));
}

async function italian(
  options: {
    readonly settings?: Parameters<InProcessApi['seed']['settings']>[0];
    readonly openingBook?: Record<string, { readonly eco: string; readonly name: string }>;
  } = {},
): Promise<{ api: InProcessApi; repertoireId: string }> {
  const api = await inProcessApi({ endpoints: ENDPOINTS, openingBook: fakeOpeningBook(options.openingBook) });
  await api.seed.settings({ onboarded: true, ...options.settings });
  const white = await api.seed.repertoire('white', 'Italian');
  await api.seed.line(white.id, ITALIAN);
  return { api, repertoireId: white.id };
}

function openPractice(
  request?: Parameters<typeof routes.practice>[0],
  route = routes.practice(request),
): RenderedScreen {
  return renderScreen(<PracticeScreen />, { route, path: '/practice', routes: { '/': <p>Home</p> } });
}

async function practiceItalianLine(): Promise<void> {
  await promptShown();
  await play('e2e4');
  await play('g1f3');
  await play('f1c4');
  await screen.findByRole('heading', { name: 'Practice complete!' });
}

async function revealMove(): Promise<void> {
  await click(screen.getByRole('button', { name: /give me a hint/ }));
  await click(await screen.findByRole('button', { name: /show me the answer/ }));
  await screen.findByText('e4');
}

/** Waits for the first prompt, and for the screen to settle on it (React runs its effects on fake time). */
async function promptShown(): Promise<void> {
  await screen.findByText(FIRST_PROMPT);
  await runFakeTime(300);
}

/** Clicks like the user, then lets the requests it triggers finish. */
async function click(element: Element): Promise<void> {
  await userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) }).click(element);
  await runFakeTime(300);
}

/** Types like the user (`'h'`, `'{Escape}'`), then lets the requests it triggers finish. */
async function type(keys: string): Promise<void> {
  await userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) }).keyboard(keys);
  await runFakeTime(300);
}

function currentUrl(view: RenderedScreen): string {
  return `${view.location().pathname}${view.location().search}`;
}

function counters(): string {
  const due = screen.getByTitle('Moves still due in this session').textContent.replace('Due', '');
  const correct = screen.getByTitle('Correct answers').textContent;
  const wrong = screen.getByTitle('Wrong answers').textContent;
  return `${due} due · ${correct} correct · ${wrong} wrong`;
}

function movesShown(): string[] {
  const list = screen.queryByRole('list', { name: 'Moves' });
  return list
    ? within(list)
        .getAllByRole('listitem')
        .map((item) => item.textContent)
    : [];
}

function summaryLines(): string[] {
  return screen.getAllByRole('listitem').map((item) => item.textContent);
}

function bodies(requests: readonly RecordedRequest[]): unknown[] {
  return requests.map((request) => request.body);
}

/** Clicks the from and to squares of `uci` on the board, then lets the answer and the board animations finish. */
async function play(uci: string): Promise<void> {
  // lets the screen settle first: React effects and board animations run on fake time
  await runFakeTime(500);
  playOnBoard(uci.slice(0, 2), uci.slice(2, 4));
  await runFakeTime(10);
  await runFakeTime();
}
