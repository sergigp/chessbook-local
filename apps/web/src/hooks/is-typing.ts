/**
 * True when a key event comes from a text field (input, textarea, select or contenteditable): keyboard shortcuts
 * ignore it so typing is never taken as a command.
 */
export function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || TEXT_FIELD_TAGS.includes(target.tagName);
}

const TEXT_FIELD_TAGS: readonly string[] = ['INPUT', 'TEXTAREA', 'SELECT'];
