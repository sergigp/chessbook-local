import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BrowseScreen } from './browse-screen';

describe('BrowseScreen', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('should show a load error instead of the empty state when the tree request fails', async () => {
    vi.stubGlobal('fetch', failingTreeFetch);
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter initialEntries={['/repertoires/r1/browse']}>
          <Routes>
            <Route path="/repertoires/:id/browse" element={<BrowseScreen />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByText('Could not load this repertoire')).toBeDefined();
    expect(screen.queryByText('Nothing saved yet')).toBeNull();
  });
});

async function failingTreeFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const request = input instanceof Request ? input : new Request(new URL(String(input), 'http://localhost'), init);
  if (new URL(request.url).pathname.endsWith('/tree')) {
    return Response.json({ error: 'database is locked' }, { status: 500 });
  }
  return Response.json({ error: 'Repertoire not found' }, { status: 404 });
}
