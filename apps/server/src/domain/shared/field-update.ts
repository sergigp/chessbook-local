/** A change to an optional field: set it to a value, or clear it back to its default. */
export type FieldUpdate<T> = { readonly kind: 'set'; readonly value: T } | { readonly kind: 'clear' };

/** The field's value after `update`; an absent update keeps `current`. */
export function applyFieldUpdate<T>(current: T | undefined, update: FieldUpdate<T> | undefined): T | undefined {
  if (update === undefined) return current;
  switch (update.kind) {
    case 'set':
      return update.value;
    case 'clear':
      return undefined;
    default: {
      const unreachable: never = update;
      return unreachable;
    }
  }
}
