import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS } from '@chessbook/domain/settings/settings';
import { OnboardingScreen } from './onboarding-screen';

interface RecordedPatch {
  readonly body: unknown;
}

describe('OnboardingScreen', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('should let the user finish setup when no white repertoire exists', async () => {
    const patches: RecordedPatch[] = [];
    vi.stubGlobal('fetch', fakeApi(patches));
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter initialEntries={['/onboarding']}>
          <Routes>
            <Route path="/onboarding" element={<OnboardingScreen />} />
            <Route path="/" element={<p>Home</p>} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(
      await screen.findByText('You have no White repertoire yet. Create one from home to start building.'),
    ).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Finish setup' }));

    expect(await screen.findByText('Home')).toBeDefined();
    await waitFor(() => expect(patches.at(-1)).toEqual({ body: { onboarded: true } }));
  });
});

function fakeApi(patches: RecordedPatch[]) {
  return async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const request = input instanceof Request ? input : new Request(new URL(String(input), 'http://localhost'), init);
    const path = new URL(request.url).pathname;
    if (path === '/api/settings' && request.method === 'PATCH') {
      const body: unknown = await request.json();
      patches.push({ body });
      return Response.json({ ...DEFAULT_SETTINGS, ...(body as object) });
    }
    if (path === '/api/settings') return Response.json(DEFAULT_SETTINGS);
    if (path === '/api/repertoires') {
      return Response.json([{ id: 'b1', name: 'Black', side: 'black', moveCount: 0, dueCount: 0, coverage: 0 }]);
    }
    return Response.json({ error: 'Not found' }, { status: 404 });
  };
}
