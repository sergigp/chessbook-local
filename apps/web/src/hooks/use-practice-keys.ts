import { useEffect, useRef } from 'react';
import { isTyping } from './is-typing';

export interface PracticeKeysHandlers {
  readonly onHint: () => void;
  readonly onContinue: () => void;
  readonly onExit: () => void;
  readonly enabled: boolean;
}

/**
 * `h` hint, Space continue, Esc leave. Ignored while typing or with modifiers; Space on a focused button presses
 * that button instead.
 *
 * @example usePracticeKeys({ onHint: requestHint, onContinue: advance, onExit: exit, enabled: !confirmExit });
 */
export function usePracticeKeys(handlers: PracticeKeysHandlers): void {
  const latest = useRef(handlers);
  useEffect(() => {
    latest.current = handlers;
  });
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const { enabled, onHint, onContinue, onExit } = latest.current;
      if (!enabled || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      if (isTyping(event.target)) return;
      if (event.key === 'h' || event.key === 'H') onHint();
      else if (event.key === ' ') {
        if (event.target instanceof HTMLButtonElement) return;
        event.preventDefault();
        onContinue();
      } else if (event.key === 'Escape') onExit();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}
