import { hc } from 'hono/client';
import { z } from 'zod';
import type { AppType } from '@chessbook/server/app-type';

const ErrorBody = z.object({ error: z.string() });

const ValidatorErrorBody = z.object({ error: z.object({ message: z.string() }) });

const ZodIssues = z.array(z.object({ message: z.string() }));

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

/**
 * Message of a non-2xx body: `{error: string}` from handlers, or the validator's
 * `{success: false, error: {name, message}}` whose `message` is a JSON list of Zod issues.
 */
export function errorMessage(body: unknown, status: number): string {
  const handlerError = ErrorBody.safeParse(body);
  if (handlerError.success) return handlerError.data.error;
  // TODO(server-dto): drop once every 400 body is `{error}`
  const validatorError = ValidatorErrorBody.safeParse(body);
  if (!validatorError.success) return `Request failed (${status})`;
  const { message } = validatorError.data.error;
  const issues = ZodIssues.safeParse(parseJson(message));
  if (issues.success && issues.data.length > 0) {
    return `Invalid request: ${issues.data.map((issue) => issue.message).join('; ')}`;
  }
  return message || `Request failed (${status})`;
}

async function ensureOk(response: Promise<JsonResponse>): Promise<JsonResponse> {
  const res = await response;
  if (!res.ok) throw new ApiError(errorMessage(await res.json().catch(() => undefined), res.status), res.status);
  return res;
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
