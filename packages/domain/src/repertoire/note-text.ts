import { z } from 'zod';

export const NoteText = z.string().max(4000).brand('NoteText');
export type NoteText = z.infer<typeof NoteText>;
