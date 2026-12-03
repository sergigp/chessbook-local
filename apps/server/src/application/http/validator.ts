import { zValidator } from '@hono/zod-validator';
import type { ValidationTargets } from 'hono';
import type { z } from 'zod';

/**
 * Validates one part of the request with `schema`; an invalid request is answered with a 400 whose `{error}` lists
 * the issue messages, and never reaches the handler.
 */
export function validator<Target extends keyof ValidationTargets, Schema extends z.ZodType>(
  target: Target,
  schema: Schema,
) {
  return zValidator(target, schema, (result, c) => {
    if (!result.success) return c.json({ error: invalidRequestMessage(result.error.issues) }, 400);
  });
}

function invalidRequestMessage(issues: readonly z.core.$ZodIssue[]): string {
  return `Invalid request: ${issues.map((issue) => issue.message).join('; ')}`;
}
