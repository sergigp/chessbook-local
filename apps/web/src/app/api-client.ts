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
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new ApiError(body.error ?? `Request failed (${res.status})`, res.status);
  }
  return (await res.json()) as SuccessBody<R>;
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
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new ApiError(body.error ?? `Request failed (${res.status})`, res.status);
  }
  return schema.parse(await res.json());
}
