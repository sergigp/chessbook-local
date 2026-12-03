import '@lichess-org/chessground/assets/chessground.base.css';
import '@lichess-org/chessground/assets/chessground.cburnett.css';
import { Chessground } from '@lichess-org/chessground';
import type { Api } from '@lichess-org/chessground/api';
import type { Config } from '@lichess-org/chessground/config';
import type { DrawBrushes, DrawShape } from '@lichess-org/chessground/draw';
import type { Key } from '@lichess-org/chessground/types';
import { useEffect, useRef, useState } from 'react';
import type { AnimationSpeed } from '@chessbook/domain/settings/animation-speed';
import type { Side } from '@chessbook/domain/chess/side';
import type { Uci } from '@chessbook/domain/chess/uci';
import {
  boardFenAfter,
  describeBoard,
  gestureToUci,
  isPromotion,
  moveKind,
  uciSquares,
  type PromotionRole,
} from '../../lib/board-position';
import { ANIMATION_MS } from '../../lib/animation-duration';
import { PromotionPicker } from './promotion-picker';
import { runRejection } from '../../lib/rejection';
import { playSound } from '../../adapters/sounds';
import styles from './chessboard.module.css';

const BRUSHES: DrawBrushes = {
  green: { key: 'g', color: '#3fae5f', opacity: 0.85, lineWidth: 10 },
  amber: { key: 'a', color: '#f5a524', opacity: 0.85, lineWidth: 10 },
  red: { key: 'r', color: '#e5534b', opacity: 0.85, lineWidth: 10 },
  blue: { key: 'b', color: '#4a8fe7', opacity: 0.85, lineWidth: 10 },
  yellow: { key: 'y', color: '#f5d524', opacity: 0.85, lineWidth: 10 },
};

export type ArrowBrush = 'green' | 'amber' | 'red' | 'blue';

/** An arrow (or a circle when `from === to`). */
export interface BoardArrow {
  readonly from: string;
  readonly to: string;
  readonly brush: ArrowBrush;
}

/** A move to show, flash red and take back. Change `key` to replay the same move again. */
export interface RejectedMove {
  readonly uci: string;
  readonly key: string | number;
}

export interface ChessboardProps {
  /** position to show (EPD or FEN) */
  readonly epd: string;
  /** default 'white' */
  readonly orientation?: Side;
  /** who may drag pieces; default: the side to move. Pieces of that colour only move when it is their turn. */
  readonly movableColor?: Side | 'none';
  /** a legal move made on the board, as standard UCI (castling `e1g1`, promotions `e7e8q`) */
  readonly onMove?: (uci: Uci) => void;
  /** highlighted last move, UCI */
  readonly lastMove?: string;
  readonly arrows?: readonly BoardArrow[];
  /** default 'normal' */
  readonly animation?: AnimationSpeed;
  /** default true */
  readonly coordinates?: boolean;
  /** play move / capture / check sounds when `epd` advances by `lastMove` (default true) */
  readonly sound?: boolean;
  /** shows this move, flashes it red, then reverts to `epd` after ~500 ms */
  readonly rejectedMove?: RejectedMove;
  /** called once the rejected move has been taken back */
  readonly onRejectionEnd?: () => void;
  readonly className?: string;
}

/**
 * Chessground board with legal-move dragging, promotion picker, arrows, last-move/check highlights and wrong-move
 * rejection. Controlled: after `onMove`, advance `epd` (accept) or set `rejectedMove` (reject); while you decide the
 * dragged piece stays where it was dropped. Fills its parent's box as the largest square that fits.
 *
 * @example
 * <Chessboard epd={epd} orientation="white" movableColor="white" lastMove={line.at(-1)}
 *   arrows={[{ from: 'g1', to: 'f3', brush: 'green' }]} onMove={(uci) => setLine([...line, uci])} />
 */
export function Chessboard(props: ChessboardProps) {
  const boardElement = useRef<HTMLDivElement>(null);
  const api = useRef<Api | undefined>(undefined);
  const latest = useRef(props);
  const rejecting = useRef(false);
  const previousEpd = useRef(props.epd);
  const [promotion, setPromotion] = useState<{ from: Key; to: Key } | undefined>(undefined);
  const promotionPending = useRef(false);

  useEffect(() => {
    latest.current = props;
    promotionPending.current = promotion !== undefined;
  });

  useEffect(() => {
    if (!boardElement.current) return;
    const onAfter = (from: Key, to: Key) => {
      const { epd, onMove } = latest.current;
      if (isPromotion(epd, from, to)) {
        promotionPending.current = true;
        setPromotion({ from, to });
        api.current?.set({ movable: { color: undefined } });
        return;
      }
      const uci = gestureToUci(epd, from, to);
      if (uci) onMove?.(uci);
    };
    const instance = Chessground(boardElement.current, {
      ...configFor(latest.current, { locked: false }),
      fen: describeBoard(latest.current.epd)?.fen,
      disableContextMenu: true,
      drawable: { enabled: false, visible: true, brushes: BRUSHES },
      movable: { ...configFor(latest.current, { locked: false }).movable, events: { after: onAfter } },
    });
    api.current = instance;
    // arrows are cached by shape, not by size: redraw them when the board is first laid out or resized
    let lastSize = 0;
    const resizeObserver =
      typeof ResizeObserver === 'undefined'
        ? undefined
        : new ResizeObserver(([entry]) => {
            const size = Math.round(entry?.contentRect.width ?? 0);
            if (size === 0 || size === lastSize) return;
            lastSize = size;
            instance.redrawAll();
          });
    resizeObserver?.observe(boardElement.current);
    return () => {
      resizeObserver?.disconnect();
      instance.destroy();
      api.current = undefined;
    };
  }, []);

  // position: only re-synced when the epd prop changes (a dropped piece stays until the parent decides)
  useEffect(() => {
    const instance = api.current;
    if (!instance || rejecting.current) return;
    const before = previousEpd.current;
    previousEpd.current = props.epd;
    instance.set({ fen: describeBoard(props.epd)?.fen });
    if (props.sound !== false && before !== props.epd && props.lastMove) {
      const advancedByLastMove = boardFenAfter(before, props.lastMove) === describeBoard(props.epd)?.fen;
      const kind = advancedByLastMove ? moveKind(before, props.lastMove) : undefined;
      if (kind) playSound(kind);
    }
  }, [props.epd, props.lastMove, props.sound]);

  // everything else
  const arrowsKey = JSON.stringify(props.arrows ?? []);
  useEffect(() => {
    if (!api.current || rejecting.current) return;
    api.current.set(configFor(latest.current, { locked: promotionPending.current }));
  }, [
    props.epd,
    props.orientation,
    props.movableColor,
    props.lastMove,
    arrowsKey,
    props.animation,
    props.coordinates,
    promotion,
  ]);

  // wrong move: show, flash, take back
  const rejectedKey = props.rejectedMove ? `${props.rejectedMove.key}:${props.rejectedMove.uci}` : undefined;
  useEffect(() => {
    const instance = api.current;
    const rejected = latest.current.rejectedMove;
    if (!instance || !rejected || !rejectedKey) return;
    const [from, to] = uciSquares(rejected.uci);
    const cancel = runRejection({
      show: () => {
        rejecting.current = true;
        const { epd } = latest.current;
        const after = boardFenAfter(epd, rejected.uci);
        if (after && instance.getFen() !== after) {
          instance.set({ fen: describeBoard(epd)?.fen });
          if (rejected.uci.length === 5) instance.set({ fen: after });
          else instance.move(from, to);
        }
        instance.set({
          lastMove: [from, to],
          highlight: {
            custom: new Map([
              [from, 'wrong'],
              [to, 'wrong'],
            ]),
          },
          movable: { color: undefined, dests: new Map() },
          drawable: { autoShapes: [] },
        });
      },
      revert: () => {
        rejecting.current = false;
        instance.set({
          ...configFor(latest.current, { locked: false }),
          fen: describeBoard(latest.current.epd)?.fen,
          highlight: { custom: new Map() },
        });
        latest.current.onRejectionEnd?.();
      },
    });
    return () => {
      cancel();
      if (!rejecting.current) return;
      // cancelled mid-flash (cleared, replaced or unmounted): unlock and catch up with the current props
      rejecting.current = false;
      if (api.current !== instance) return;
      previousEpd.current = latest.current.epd;
      instance.set({
        ...configFor(latest.current, { locked: promotionPending.current }),
        fen: describeBoard(latest.current.epd)?.fen,
        highlight: { custom: new Map() },
      });
    };
  }, [rejectedKey]);

  const choosePromotion = (role: PromotionRole | undefined) => {
    const pending = promotion;
    setPromotion(undefined);
    promotionPending.current = false;
    if (!pending) return;
    const uci = role && gestureToUci(props.epd, pending.from, pending.to, role);
    if (uci) {
      props.onMove?.(uci);
    } else {
      api.current?.set({ fen: describeBoard(props.epd)?.fen });
    }
  };

  const orientation = props.orientation ?? 'white';
  return (
    <div className={`${styles.root} ${props.className ?? ''}`}>
      <div className={styles.square}>
        <div ref={boardElement} className={styles.board} data-orientation={orientation} />
        {promotion && (
          <PromotionPicker
            square={promotion.to}
            color={describeBoard(props.epd)?.turnColor ?? 'white'}
            orientation={orientation}
            onChoose={choosePromotion}
          />
        )}
      </div>
    </div>
  );
}

function configFor(props: ChessboardProps, options: { locked: boolean }): Config {
  const position = describeBoard(props.epd);
  const turn = position?.turnColor ?? 'white';
  const movable = props.movableColor ?? turn;
  const canMove = !options.locked && movable !== 'none' && movable === turn;
  return {
    orientation: props.orientation ?? 'white',
    turnColor: turn,
    check: position?.check ?? false,
    lastMove: props.lastMove ? uciSquares(props.lastMove) : undefined,
    coordinates: props.coordinates ?? true,
    animation: {
      enabled: (props.animation ?? 'normal') !== 'none',
      duration: ANIMATION_MS[props.animation ?? 'normal'],
    },
    highlight: { lastMove: true, check: true },
    movable: {
      free: false,
      color: canMove ? movable : undefined,
      dests: canMove ? position?.dests : new Map(),
      showDests: true,
      rookCastle: true,
    },
    premovable: { enabled: false },
    draggable: { enabled: true, showGhost: true },
    selectable: { enabled: true },
    drawable: { autoShapes: (props.arrows ?? []).map(toShape) },
  };
}

function toShape(arrow: BoardArrow): DrawShape {
  return arrow.from === arrow.to
    ? { orig: arrow.from as Key, brush: arrow.brush }
    : { orig: arrow.from as Key, dest: arrow.to as Key, brush: arrow.brush };
}
