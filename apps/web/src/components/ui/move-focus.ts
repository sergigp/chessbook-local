import type { KeyboardEvent } from 'react';

/** Arrow keys select the previous / next item of a radio-like group and move the focus with the selection. */
export function moveFocus<T extends string>(
  event: KeyboardEvent<HTMLButtonElement>,
  items: readonly { readonly id: T }[],
  value: T,
  onChange: (id: T) => void,
): void {
  const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
  if (step === 0) return;
  event.preventDefault();
  event.stopPropagation();
  const index = items.findIndex((item) => item.id === value);
  const next = items[(index + step + items.length) % items.length];
  if (!next) return;
  onChange(next.id);
  const siblings = event.currentTarget.parentElement?.querySelectorAll('button');
  siblings?.[items.indexOf(next)]?.focus();
}
