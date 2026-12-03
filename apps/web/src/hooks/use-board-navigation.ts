import { useEffect, useRef } from 'react';

export interface BoardNavigationOptions {
  /** currently shown ply (0 = start of the line) */
  readonly ply: number;
  /** last reachable ply (line length) */
  readonly maxPly: number;
  /** called with the new ply; never called with the current one */
  readonly onNavigate: (ply: number) => void;
  /** default true */
  readonly enabled?: boolean;
}

/**
 * ← / → step one ply, Home / End jump to the ends of the line.
 * Ignored while focus is in an input, textarea, select or contenteditable, and when a modifier key is held.
 *
 * @example useBoardNavigation({ ply, maxPly: line.length, onNavigate: setPly });
 */
export function useBoardNavigation(options: BoardNavigationOptions): void {
  const latest = useRef(options);
  useEffect(() => {
    latest.current = options;
  });

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const { ply, maxPly, onNavigate, enabled = true } = latest.current;
      if (!enabled || event.defaultPrevented || hasModifier(event) || isTyping(event.target)) return;
      const target = targetPly(event.key, ply, maxPly);
      if (target === undefined) return;
      event.preventDefault();
      if (target !== ply) onNavigate(target);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}

/** The ply a navigation key leads to, undefined for other keys. */
export function targetPly(key: string, ply: number, maxPly: number): number | undefined {
  switch (key) {
    case 'ArrowLeft':
      return Math.max(0, ply - 1);
    case 'ArrowRight':
      return Math.min(maxPly, ply + 1);
    case 'Home':
      return 0;
    case 'End':
      return maxPly;
    default:
      return undefined;
  }
}

function hasModifier(event: KeyboardEvent): boolean {
  return event.altKey || event.ctrlKey || event.metaKey || event.shiftKey;
}

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
}
