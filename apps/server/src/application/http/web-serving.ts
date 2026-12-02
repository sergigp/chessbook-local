import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import { resolve } from 'node:path';

/**
 * Root app: the API, a JSON 404 for any `/api` request no route matched, and, when the web app is built (`webDist`),
 * its static files with `index.html` as the fallback for client-side routes.
 *
 * @example serve({ fetch: createRootApp(app, existsSync(webDist) ? webDist : undefined).fetch })
 */
export function createRootApp(api: Hono, webDist?: string): Hono {
  const root = new Hono().route('/', api);
  root.all('/api', (c) => c.json({ error: 'Not found' }, 404));
  root.all('/api/*', (c) => c.json({ error: 'Not found' }, 404));
  if (webDist !== undefined) {
    root.use('*', serveStatic({ root: webDist }));
    root.get('*', serveStatic({ path: resolve(webDist, 'index.html') }));
  }
  return root;
}
