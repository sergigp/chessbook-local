import { z } from 'zod';

export const NoteText = z.string().max(4000);
export type NoteText = z.infer<typeof NoteText>;
