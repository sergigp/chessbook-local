import { z } from 'zod';
import { NoteText } from './note-text';
import { Epd } from '../chess/epd';
import { Uci } from '../chess/uci';
import { RepertoireId } from './repertoire-id';

export const Note = z.object({ repertoireId: RepertoireId, epd: Epd, uci: Uci, text: NoteText });
export type Note = z.infer<typeof Note>;
