import { describe, expect, it } from 'vitest';
import { ApiError, errorMessage, unwrap } from './api-client';

function response(status: number, body: unknown) {
  return Promise.resolve({ ok: false, status, json: () => Promise.resolve(body) });
}

describe('unwrap', () => {
  it('should throw the handler error message', async () => {
    await expect(unwrap(response(422, { error: 'Lichess study x not found' }))).rejects.toEqual(
      new ApiError('Lichess study x not found', 422),
    );
  });

  it('should throw the issue messages of a validation failure instead of [object Object]', async () => {
    const body = {
      success: false,
      error: {
        name: 'ZodError',
        message: JSON.stringify([{ code: 'invalid_union', path: [], message: 'Invalid input' }]),
      },
    };

    const error = await unwrap(response(400, body)).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).message).toBe('Invalid request: Invalid input');
    expect((error as ApiError).status).toBe(400);
  });
});

describe('errorMessage', () => {
  it('should use a non-JSON validator message as is', () => {
    expect(errorMessage({ success: false, error: { name: 'ZodError', message: 'bad' } }, 400)).toBe('bad');
  });

  it('should fall back to the status when the body has no message', () => {
    expect(errorMessage({}, 500)).toBe('Request failed (500)');
    expect(errorMessage(null, 502)).toBe('Request failed (502)');
    expect(errorMessage({ error: { name: 'X' } }, 400)).toBe('Request failed (400)');
  });
});
