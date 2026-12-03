import type { z } from 'zod';
import { SrsCard } from '../../domain/practice/srs-card';

/** A valid new card of `move-1` due at the test start; override any field (plain strings are parsed into brands). */
export function anSrsCard(overrides: Partial<z.input<typeof SrsCard>> = {}): SrsCard {
  return SrsCard.parse({
    moveId: 'move-1',
    state: 0,
    stability: 0,
    difficulty: 0,
    dueAt: '2026-11-30T12:00:00.000Z',
    reps: 0,
    lapses: 0,
    learningSteps: 0,
    scheduledDays: 0,
    ...overrides,
  });
}
