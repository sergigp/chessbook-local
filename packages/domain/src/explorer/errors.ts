import { TaggedError } from 'better-result';

export class ModelGameNotFound extends TaggedError('ModelGameNotFound')<{ id: string; message: string }> {}
export class ModelGameUnavailable extends TaggedError('ModelGameUnavailable')<{ id: string; message: string }> {}
export class IllegalPosition extends TaggedError('IllegalPosition')<{ epd: string; message: string }> {}
export class IllegalMove extends TaggedError('IllegalMove')<{ epd: string; uci: string; message: string }> {}
