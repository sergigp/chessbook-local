import { hc } from 'hono/client';
import type { AppType } from '@chessbook/server/app-type';

/** Typed RPC client: `api.api.settings.$get()`. */
export const api = hc<AppType>('/');

/** Throws on non-2xx with the server's `{error}` message; returns parsed JSON. */
export async function unwrap<T>(response: Promise<{ ok: boolean; status: number; json(): Promise<T> }>): Promise<T> {
  const res = await response;
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error ?? `Request failed (${res.status})`);
  }
  return res.json();
}
