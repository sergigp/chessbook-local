import { plural } from './plural';

/** A destructive repertoire action waiting for confirmation. */
export type RepertoireConfirm =
  | { readonly kind: 'remove-autofilled' }
  | { readonly kind: 'trim'; readonly count: number }
  | { readonly kind: 'delete' };

/** The confirmation dialog's title, description and button. */
export interface ConfirmCopy {
  readonly title: string;
  readonly description: string;
  readonly action: string;
}

export function repertoireConfirmCopy(
  confirm: RepertoireConfirm,
  repertoire: { readonly name: string; readonly autofilledCount: number },
): ConfirmCopy {
  switch (confirm.kind) {
    case 'delete':
      return {
        title: `Delete ${repertoire.name}?`,
        description: 'Every move, note and practice history of this repertoire is removed. This cannot be undone.',
        action: 'Delete repertoire',
      };
    case 'trim':
      return {
        title: `Trim ${plural(confirm.count, 'move')}?`,
        description: 'These moves are below half your coverage threshold. Moves you added by hand are kept.',
        action: 'Trim moves',
      };
    case 'remove-autofilled':
      return {
        title: 'Remove autofilled moves?',
        description: `${plural(repertoire.autofilledCount, 'autofilled move')} and the lines after them are removed. Moves you added yourself stay.`,
        action: 'Remove moves',
      };
    default: {
      const never: never = confirm;
      return never;
    }
  }
}
