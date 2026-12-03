import { describe, expect, it } from 'vitest';
import { assertOnlyDeclaredRequests, inProcessApi } from './in-process-api';

describe('inProcessApi', () => {
  it('should answer a declared endpoint from the real server', async () => {
    await inProcessApi({ endpoints: ['GET /api/repertoires'] });

    const response = await fetch('/api/repertoires');

    expect({ status: response.status, body: await response.json() }).toEqual({ status: 200, body: [] });
    expect(() => assertOnlyDeclaredRequests()).not.toThrow();
  });

  it('should fail the test if it calls an undeclared endpoint', async () => {
    await inProcessApi({ endpoints: ['GET /api/repertoires'] });

    const response = await fetch('/api/settings');

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 501,
      body: { error: 'undeclared endpoint GET /api/settings' },
    });
    expect(() => assertOnlyDeclaredRequests()).toThrow('requests to undeclared endpoints: GET /api/settings');
  });

  it('should count an overridden route as declared', async () => {
    const api = await inProcessApi({ endpoints: [] });
    api.failRoute('GET', '/api/settings', 500);

    const response = await fetch('/api/settings');

    expect(response.status).toBe(500);
    expect(() => assertOnlyDeclaredRequests()).not.toThrow();
  });
});
