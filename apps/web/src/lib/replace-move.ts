/** How replacing a saved own move ended. */
export type ReplaceOutcome =
  | { readonly kind: 'replaced' }
  | { readonly kind: 'save-failed'; readonly error: Error }
  | { readonly kind: 'remove-failed'; readonly error: Error };

/**
 * Replaces a saved own move: saves the new move first and removes the old one only once the save succeeded, so a
 * failed save never leaves the position without the old move and its continuation.
 */
export async function replaceMove(steps: {
  readonly save: () => Promise<unknown>;
  readonly remove: () => Promise<unknown>;
}): Promise<ReplaceOutcome> {
  try {
    await steps.save();
  } catch (error) {
    return { kind: 'save-failed', error: asError(error) };
  }
  try {
    await steps.remove();
  } catch (error) {
    return { kind: 'remove-failed', error: asError(error) };
  }
  return { kind: 'replaced' };
}

function asError(error: unknown): Error {
  return error instanceof Error ? error : new Error(String(error));
}
