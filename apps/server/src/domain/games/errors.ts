import { TaggedError } from 'better-result';

export class NoUsernameConfigured extends TaggedError('NoUsernameConfigured')<{ message: string }> {}
export class PlayerNotFound extends TaggedError('PlayerNotFound')<{ username: string; message: string }> {}
