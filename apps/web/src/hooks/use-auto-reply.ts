import { useEffect, useRef, useState } from 'react';
import type { Uci } from '@chessbook/domain/chess/uci';
import { AUTO_REPLY_MS } from '../lib/auto-reply';
import { lineKey, parseLineParam } from '../lib/line-param';

/** The builder's auto-reply: whether it is under way and how to arm it. */
export interface AutoReply {
  /** the reply is about to be played at the current line */
  readonly autoReplying: boolean;
  /** arms the auto-reply for the line about to be shown, or disarms it (`undefined`) */
  readonly armFor: (line: readonly Uci[] | undefined) => void;
}

/**
 * Plays `upcoming` after `AUTO_REPLY_MS` once the line the auto-reply was armed for is shown, by navigating to
 * `line + upcoming`. Leaving the line before then cancels it.
 *
 * @example const autoReply = useAutoReply(line, upcoming, onNavigate); autoReply.armFor([...line, uci]);
 */
export function useAutoReply(
  line: readonly Uci[],
  upcoming: Uci | undefined,
  onNavigate: (line: Uci[]) => void,
): AutoReply {
  const key = lineKey(line);
  const [armedFor, setArmedFor] = useState<string | undefined>(undefined);
  const latestNavigate = useRef(onNavigate);
  useEffect(() => {
    latestNavigate.current = onNavigate;
  });
  useEffect(() => {
    if (armedFor !== key || !upcoming) return;
    const timer = setTimeout(() => {
      setArmedFor(undefined);
      latestNavigate.current([...parseLineParam(key), upcoming]);
    }, AUTO_REPLY_MS);
    return () => clearTimeout(timer);
  }, [armedFor, key, upcoming]);
  return {
    autoReplying: armedFor === key && upcoming !== undefined,
    armFor: (next) => setArmedFor(next ? lineKey(next) : undefined),
  };
}
