import { hc } from 'hono/client';
import { z } from 'zod';
import type { AppType } from '@chessbook/server/app-type';

const ErrorBody = z.object({ error: z.string() });

/** Typed RPC client, used only by the endpoint functions of `api/`: its types are a claim, every response is parsed. */
export const client = hc<AppType>('/');

/** What `http.ts` needs of a (typed hono) response. */
export interface JsonResponse {
  readonly ok: boolean;
  readonly status: number;
  json(): Promise<unknown>;
}

/** A non-2xx response; `status` lets callers tell 404 / 422 / 5xx apart. */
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
 * Throws `ApiError` on non-2xx with the server's `{error}` message; returns the 2xx body parsed with `schema`.
 *
 * @example const settings = await parsed(client.api.settings.$get(), Settings);
 */
export async function parsed<S extends z.ZodType>(response: Promise<JsonResponse>, schema: S): Promise<z.output<S>> {
  const res = await ensureOk(response);
  return schema.parse(await res.json());
}

/** Throws `ApiError` on non-2xx with the server's `{error}` message; for answers without a body (204). */
export async function empty(response: Promise<JsonResponse>): Promise<void> {
  await ensureOk(response);
}

/** Message of a non-2xx body: the server's `{error: string}` (validation failures included), else the status. */
export function errorMessage(body: unknown, status: number): string {
  const error = ErrorBody.safeParse(body);
  return error.success ? error.data.error : `Request failed (${status})`;
}

async function ensureOk(response: Promise<JsonResponse>): Promise<JsonResponse> {
  const res = await response;
  if (!res.ok) throw new ApiError(errorMessage(await res.json().catch(() => undefined), res.status), res.status);
  return res;
}
