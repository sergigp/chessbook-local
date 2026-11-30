import { z } from 'zod';
import { Epd } from '../chess/epd';
import { Uci } from '../chess/uci';
import { RepertoireId } from './repertoire-id';

export const NoteText = z.string().max(4000);

export const Note = z.object({ repertoireId: RepertoireId, epd: Epd, uci: Uci, text: NoteText });
export type Note = z.infer<typeof Note>;
