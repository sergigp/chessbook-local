import { describe, expect, it } from 'vitest';
import { replaceMove } from './replace-move';

describe('replaceMove', () => {
  it('should keep the old move when saving its replacement fails', async () => {
    const steps: string[] = [];
    const outcome = await replaceMove({
      save: () => {
        steps.push('save');
        return Promise.reject(new Error('offline'));
      },
      remove: () => {
        steps.push('remove');
        return Promise.resolve();
      },
    });
    expect(outcome).toEqual({ kind: 'save-failed', error: new Error('offline') });
    expect(steps).toEqual(['save']);
  });

  it('should remove the old move only after its replacement is saved', async () => {
    const steps: string[] = [];
    const outcome = await replaceMove({
      save: () => Promise.resolve(steps.push('save')),
      remove: () => Promise.resolve(steps.push('remove')),
    });
    expect(outcome).toEqual({ kind: 'replaced' });
    expect(steps).toEqual(['save', 'remove']);
  });
});
