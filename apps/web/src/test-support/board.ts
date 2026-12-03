import { vi } from 'vitest';

/** the fixed size of the chessground board under jsdom */
const BOARD_SIZE = 800;

/**
 * Lets tests click pieces on the chessground board: jsdom has no layout (the board gets a fixed 800 px box) and
 * chessground ignores untrusted `mousedown` events (the board's listener sees them as trusted). Call in `beforeEach`,
 * with `vi.restoreAllMocks()` in `afterEach`.
 *
 * @example
 * beforeEach(() => boardGestures());
 * afterEach(() => vi.restoreAllMocks());
 * playOnBoard('e2', 'e4');
 */
export function boardGestures(): void {
  const rect = Element.prototype.getBoundingClientRect;
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    return this.tagName === 'CG-BOARD' ? new DOMRect(0, 0, BOARD_SIZE, BOARD_SIZE) : rect.call(this);
  });
  const add = EventTarget.prototype.addEventListener;
  vi.spyOn(EventTarget.prototype, 'addEventListener').mockImplementation(function (
    this: EventTarget,
    type: string,
    listener: EventListenerOrEventListenerObject | null,
    options?: boolean | AddEventListenerOptions,
  ) {
    const onBoard = this instanceof Element && this.tagName === 'CG-BOARD' && type === 'mousedown';
    const wrapped = onBoard && typeof listener === 'function' ? (event: Event) => listener(asTrusted(event)) : listener;
    add.call(this, type, wrapped, options);
  });
}

/** Clicks `from` then `to` (`'e2'`, `'e4'`) on the board on screen, from whichever side it is seen. */
export function playOnBoard(from: string, to: string): void {
  const board = document.querySelector('cg-board');
  if (!board) throw new Error('no board on screen');
  const white = document.querySelector('.orientation-black') === null;
  [from, to].forEach((square) => {
    const file = square.charCodeAt(0) - 97;
    const rank = Number(square[1]) - 1;
    const cell = BOARD_SIZE / 8;
    const clientX = ((white ? file : 7 - file) + 0.5) * cell;
    const clientY = ((white ? 7 - rank : rank) + 0.5) * cell;
    board.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, clientX, clientY }));
    document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, clientX, clientY }));
  });
}

function asTrusted(event: Event): Event {
  return new Proxy(event, {
    get: (target, key) => {
      if (key === 'isTrusted') return true;
      const value: unknown = Reflect.get(target, key, target);
      return typeof value === 'function' ? (value as (...args: unknown[]) => unknown).bind(target) : value;
    },
  });
}
