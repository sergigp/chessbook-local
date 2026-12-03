import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { ApiError, empty, errorMessage, parsed } from './http';

describe('parsed', () => {
  it('should return the body parsed with the schema', async () => {
    await expect(parsed(response(200, { name: 'x' }), z.object({ name: z.string() }))).resolves.toEqual({ name: 'x' });
  });

  it('should fail if the body does not match the schema', async () => {
    await expect(parsed(response(200, { name: 1 }), z.object({ name: z.string() }))).rejects.toBeInstanceOf(z.ZodError);
  });

  it('should fail with the error message of the response', async () => {
    await expect(parsed(response(422, { error: 'Lichess study x not found' }), z.unknown())).rejects.toEqual(
      new ApiError('Lichess study x not found', 422),
    );
  });

  it('should fail with the issue messages of a validation failure', async () => {
    const body = {
      success: false,
      error: {
        name: 'ZodError',
        message: JSON.stringify([{ code: 'invalid_union', path: [], message: 'Invalid input' }]),
      },
    };

    const error = await parsed(response(400, body), z.unknown()).catch((e: unknown) => e);

    expect(error).toEqual(new ApiError('Invalid request: Invalid input', 400));
  });
});

describe('empty', () => {
  it('should resolve on a 2xx answer', async () => {
    await expect(empty(response(204, undefined))).resolves.toBeUndefined();
  });

  it('should fail with the error message of the response', async () => {
    await expect(empty(response(404, { error: 'Repertoire not found' }))).rejects.toEqual(
      new ApiError('Repertoire not found', 404),
    );
  });
});

describe('errorMessage', () => {
  it('should use a non-JSON validator message as is', () => {
    expect(errorMessage({ success: false, error: { name: 'ZodError', message: 'bad' } }, 400)).toBe('bad');
  });

  it('should fall back to the status if the body has no message', () => {
    expect([errorMessage({}, 500), errorMessage(null, 502), errorMessage({ error: { name: 'X' } }, 400)]).toEqual([
      'Request failed (500)',
      'Request failed (502)',
      'Request failed (400)',
    ]);
  });
});

function response(status: number, body: unknown) {
  return Promise.resolve({ ok: status < 300, status, json: () => Promise.resolve(body) });
}
