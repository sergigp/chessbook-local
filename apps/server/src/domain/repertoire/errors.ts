import { TaggedError } from 'better-result';

export class RepertoireNotFound extends TaggedError('RepertoireNotFound')<{ id: string; message: string }> {}
export class IllegalLine extends TaggedError('IllegalLine')<{ line: string; message: string }> {}
export class MoveNotFound extends TaggedError('MoveNotFound')<{ epd: string; uci: string; message: string }> {}
export class GapNotFound extends TaggedError('GapNotFound')<{ epd: string; message: string }> {}
export class InvalidPgn extends TaggedError('InvalidPgn')<{ message: string }> {}
export class StudyNotFound extends TaggedError('StudyNotFound')<{ url: string; message: string }> {}
export class UndoUnavailable extends TaggedError('UndoUnavailable')<{ message: string }> {}
