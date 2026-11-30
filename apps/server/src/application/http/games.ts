import { Hono } from 'hono';

/** TODO: owned by its work package (PLAN.md §6/§8). Replace with the services the routes need. */
// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface GamesRouterDeps {}

export function gamesRouter(_deps: GamesRouterDeps) {
  return new Hono();
}
