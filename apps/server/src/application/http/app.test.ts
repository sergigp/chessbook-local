import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { describe, expect, it } from 'vitest';
import { errorHandler } from './app';

describe('error handler', () => {
  it('should answer an unexpected error without its internal message and log it', async () => {
    const logged: unknown[] = [];
    const failure = new Error('UNIQUE constraint failed: repertoire_move.repertoire_id');
    const app = new Hono()
      .get('/', () => {
        throw failure;
      })
      .onError(errorHandler((error) => logged.push(error)));

    const response = await app.request('/');

    expect({ status: response.status, body: await response.json(), logged }).toEqual({
      status: 500,
      body: { error: 'Internal server error' },
      logged: [failure],
    });
  });

  it('should keep the status and message of a deliberate http error', async () => {
    const logged: unknown[] = [];
    const app = new Hono()
      .get('/', () => {
        throw new HTTPException(400, { message: 'Malformed JSON in request body' });
      })
      .onError(errorHandler((error) => logged.push(error)));

    const response = await app.request('/');

    expect({ status: response.status, body: await response.json(), logged }).toEqual({
      status: 400,
      body: { error: 'Malformed JSON in request body' },
      logged: [],
    });
  });
});
