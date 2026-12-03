import { describe, expect, it } from 'vitest';
import { repertoireConfirmCopy } from './repertoire-confirm';

describe('repertoireConfirmCopy', () => {
  const repertoire = { name: 'Italian', autofilledCount: 4 };

  it('should describe each destructive action', () => {
    expect([
      repertoireConfirmCopy({ kind: 'delete' }, repertoire),
      repertoireConfirmCopy({ kind: 'trim', count: 1 }, repertoire),
      repertoireConfirmCopy({ kind: 'remove-autofilled' }, repertoire),
    ]).toEqual([
      {
        title: 'Delete Italian?',
        description: 'Every move, note and practice history of this repertoire is removed. This cannot be undone.',
        action: 'Delete repertoire',
      },
      {
        title: 'Trim 1 move?',
        description: 'These moves are below half your coverage threshold. Moves you added by hand are kept.',
        action: 'Trim moves',
      },
      {
        title: 'Remove autofilled moves?',
        description: '4 autofilled moves and the lines after them are removed. Moves you added yourself stay.',
        action: 'Remove moves',
      },
    ]);
  });
});
