import { Hono } from 'hono';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createRootApp } from './web-serving';

describe('root app', () => {
  const api = new Hono().basePath('/api').get('/settings', (c) => c.json({ sound: true }));

  it('should answer an unknown api route with a json 404 when the web app is built', async () => {
    const response = await createRootApp(api, webBuild()).request('/api/does-not-exist');

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 404,
      body: { error: 'Not found' },
    });
  });

  it('should answer an unknown api route with a json 404 without a web build', async () => {
    const response = await createRootApp(api).request('/api/does-not-exist', { method: 'POST' });

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 404,
      body: { error: 'Not found' },
    });
  });

  it('should answer a client-side route with index.html', async () => {
    const response = await createRootApp(api, webBuild()).request('/repertoires/abc');

    expect({ status: response.status, body: await response.text() }).toEqual({ status: 200, body: '<html>app</html>' });
  });

  it('should keep answering known api routes', async () => {
    const response = await createRootApp(api, webBuild()).request('/api/settings');

    expect({ status: response.status, body: await response.json() }).toEqual({ status: 200, body: { sound: true } });
  });
});

function webBuild(): string {
  const dir = mkdtempSync(join(tmpdir(), 'chessbook-web-'));
  writeFileSync(join(dir, 'index.html'), '<html>app</html>');
  return dir;
}
