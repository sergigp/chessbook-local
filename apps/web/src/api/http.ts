import { hc } from 'hono/client';
import type { z } from 'zod';
import type { AppType } from '@chessbook/server/app-type';

/** Typed RPC client: `api.api.settings.$get()`. */
export const api = hc<AppType>('/');

interface JsonResponse {
  readonly ok: boolean;
  readonly status: number;
  json(): Promise<unknown>;
}

/** JSON body of the 2xx variants of a typed hono response union. */
export type SuccessBody<R extends JsonResponse> = Awaited<ReturnType<Extract<R, { ok: true }>['json']>>;

/**
 * Throws `ApiError` on non-2xx with the server's `{error}` message; returns the parsed 2xx JSON, typed.
 *
 * @example const settings = await unwrap(api.api.settings.$get());
 */
export async function unwrap<R extends JsonResponse>(response: Promise<R>): Promise<SuccessBody<R>> {
  const res = await response;
  if (!res.ok) {
    throw new ApiError(errorMessage(await res.json().catch(() => ({})), res.status), res.status);
  }
  return (await res.json()) as SuccessBody<R>;
}

/**
 * Message of a non-2xx body: `{error: string}` from handlers, or the validator's
 * `{success: false, error: {name, message}}` whose `message` is a JSON list of Zod issues.
 */
export function errorMessage(body: unknown, status: number): string {
  const fallback = `Request failed (${status})`;
  const error = (body as { error?: unknown } | null)?.error;
  if (typeof error === 'string') return error;
  const message = (error as { message?: unknown } | null | undefined)?.message;
  if (typeof message !== 'string') return fallback;
  try {
    const issues = JSON.parse(message) as unknown;
    if (Array.isArray(issues)) {
      const texts = issues
        .map((issue) => (issue as { message?: unknown } | null)?.message)
        .filter((m) => typeof m === 'string');
      if (texts.length > 0) return `Invalid request: ${texts.join('; ')}`;
    }
  } catch {
    // not JSON: use the message as is
  }
  return message || fallback;
}

/** A non-2xx response; `status` lets callers tell 404 / 501 (route not implemented yet) apart. */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/**
 * Untyped escape hatch for routes not yet in `AppType`: fetches JSON and validates it with a shared Zod schema.
 *
 * @example fetchJson('/api/practice/overview', PracticeOverview)
 */
export async function fetchJson<S extends z.ZodType>(url: string, schema: S, init?: RequestInit): Promise<z.output<S>> {
  const res = await fetch(url, init);
  if (!res.ok) {
    throw new ApiError(errorMessage(await res.json().catch(() => ({})), res.status), res.status);
  }
  return schema.parse(await res.json());
}
