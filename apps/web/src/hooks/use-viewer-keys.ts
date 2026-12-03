import { useEffect, useRef } from 'react';
import { targetPly } from '../lib/navigation-key';
import { isTyping } from './is-typing';

export interface ViewerKeysOptions {
  /** currently shown ply */
  readonly ply: number;
  /** last ply of the game */
  readonly total: number;
  readonly onNavigate: (ply: number) => void;
}

/**
 * ←/→/Home/End for the model game viewer. Registered in the capture phase and marked handled, so a board screen
 * behind the panel (the builder) does not also navigate.
 *
 * @example useViewerKeys({ ply: current, total, onNavigate: go });
 */
export function useViewerKeys(options: ViewerKeysOptions): void {
  const latest = useRef(options);
  useEffect(() => {
    latest.current = options;
  });
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || isTyping(event.target)) return;
      const { ply, total, onNavigate } = latest.current;
      const next = targetPly(event.key, ply, total);
      if (next === undefined) return;
      event.preventDefault();
      event.stopPropagation();
      onNavigate(next);
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, []);
}
