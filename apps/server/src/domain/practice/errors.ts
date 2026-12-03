import { TaggedError } from 'better-result';

export class SessionNotFound extends TaggedError('SessionNotFound')<{ id: string; message: string }> {}
export class SessionFinished extends TaggedError('SessionFinished')<{ id: string; message: string }> {}
