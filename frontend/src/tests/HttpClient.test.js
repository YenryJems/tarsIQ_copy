import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setAccessToken } from '@/lib/accessToken';
import { ApiError, apiClient, unwrapResponse } from '@/lib/httpClient';

describe('httpClient (native fetch)', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    setAccessToken(null);
    globalThis.fetch = vi.fn();
  });

  afterEach(() => {
    setAccessToken(null);
    globalThis.fetch = originalFetch;
  });

  it('sends JSON requests via native fetch with credentials and Bearer token', async () => {
    setAccessToken('jwt-123');
    globalThis.fetch.mockResolvedValueOnce({
      ok: true,
      status: 201,
      statusText: 'Created',
      text: async () => JSON.stringify({ id: 9, title: 'Algorithms' }),
    });

    const response = await apiClient.post('/rooms', { title: 'Algorithms' });
    expect(unwrapResponse(response)).toEqual({ id: 9, title: 'Algorithms' });

    expect(globalThis.fetch).toHaveBeenCalledWith('/api/rooms', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer jwt-123',
      },
      body: JSON.stringify({ title: 'Algorithms' }),
    });
  });

  it('omits Content-Type header for FormData uploads so browser sets multipart boundary', async () => {
    const formData = new FormData();
    formData.append('file', new Blob(['hello'], { type: 'text/plain' }), 'notes.txt');

    globalThis.fetch.mockResolvedValueOnce({
      ok: true,
      status: 201,
      statusText: 'Created',
      text: async () => JSON.stringify({ id: 5, status: 'COMPLETED' }),
    });

    await apiClient.post('/rooms/1/materials', formData);

    const [, fetchOptions] = globalThis.fetch.mock.calls[0];
    expect(fetchOptions.body).toBe(formData);
    expect(fetchOptions.headers['Content-Type']).toBeUndefined();
  });

  it('refreshes access token via /api/auth/refresh on 401 and retries original fetch once', async () => {
    setAccessToken('expired-jwt');
    globalThis.fetch
      .mockResolvedValueOnce({
        ok: false,
        status: 401,
        statusText: 'Unauthorized',
        text: async () => JSON.stringify({ message: 'Authentication required' }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        statusText: 'OK',
        text: async () => JSON.stringify({ accessToken: 'fresh-jwt' }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        statusText: 'OK',
        text: async () => JSON.stringify({ proctoring: [], joined: [] }),
      });

    const response = await apiClient.get('/rooms');
    expect(unwrapResponse(response)).toEqual({ proctoring: [], joined: [] });
    expect(globalThis.fetch).toHaveBeenCalledTimes(3);
    expect(globalThis.fetch.mock.calls[1][0]).toBe('/api/auth/refresh');
    expect(globalThis.fetch.mock.calls[2][1].headers.Authorization).toBe('Bearer fresh-jwt');
  });

  it('does not refresh the session for verification endpoint 401 responses', async () => {
    setAccessToken('expired-jwt');
    globalThis.fetch
      .mockResolvedValueOnce({
        ok: false,
        status: 401,
        statusText: 'Unauthorized',
        text: async () => JSON.stringify({ message: 'Invalid verification token' }),
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 401,
        statusText: 'Unauthorized',
        text: async () => JSON.stringify({ message: 'Unauthorized' }),
      });

    await expect(apiClient.post('/auth/verify-email', { token: 'expired-token' })).rejects.toMatchObject({
      status: 401,
      message: 'Invalid verification token',
    });
    await expect(
      apiClient.post('/auth/resend-verification', { email: 'person@example.com' })
    ).rejects.toMatchObject({ status: 401 });

    expect(globalThis.fetch).toHaveBeenCalledTimes(2);
    expect(globalThis.fetch.mock.calls.map(([url]) => url)).toEqual([
      '/api/auth/verify-email',
      '/api/auth/resend-verification',
    ]);
  });

  it('normalizes Spring Boot validation errors into ApiError', async () => {
    globalThis.fetch.mockResolvedValueOnce({
      ok: false,
      status: 400,
      statusText: 'Bad Request',
      text: async () =>
        JSON.stringify({
          message: 'Validation failed',
          validationErrors: { email: 'Email format is invalid' },
        }),
    });

    await expect(
      apiClient.post('/auth/login', { email: 'bad', password: '123' })
    ).rejects.toMatchObject({
      name: 'ApiError',
      status: 400,
      message: 'Validation failed',
      fieldErrors: { email: 'Email format is invalid' },
    });

    await expect(
      apiClient.post('/auth/login', { email: 'bad', password: '123' }).catch((e) => {
        expect(e).toBeInstanceOf(ApiError);
        throw e;
      })
    ).rejects.toThrow();
  });
});
