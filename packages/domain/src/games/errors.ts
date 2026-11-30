import { TaggedError } from 'better-result';

export class NoUsernameConfigured extends TaggedError('NoUsernameConfigured')<{ message: string }> {}
