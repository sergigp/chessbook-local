import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS } from '@chessbook/domain/settings/settings';
import { ToastProvider } from '../../ui/toast';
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

  it('should stay on the rating step and show the error when saving the rating fails', async () => {
    const patches: RecordedPatch[] = [];
    vi.stubGlobal('fetch', fakeApi(patches, { failPatch: true }));
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <ToastProvider>
          <MemoryRouter initialEntries={['/onboarding']}>
            <Routes>
              <Route path="/onboarding" element={<OnboardingScreen />} />
            </Routes>
          </MemoryRouter>
        </ToastProvider>
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

    expect(await screen.findByText('Server unavailable')).toBeDefined();
    expect({
      title: screen.queryByText('What’s your rating?') !== null,
      patches: patches.length,
    }).toEqual({ title: true, patches: 1 });
  });
});

function fakeApi(patches: RecordedPatch[], options: { readonly failPatch?: boolean } = {}) {
  return async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const request = input instanceof Request ? input : new Request(new URL(String(input), 'http://localhost'), init);
    const path = new URL(request.url).pathname;
    if (path === '/api/settings' && request.method === 'PATCH') {
      const body: unknown = await request.json();
      patches.push({ body });
      if (options.failPatch) return Response.json({ error: 'Server unavailable' }, { status: 500 });
      return Response.json({ ...DEFAULT_SETTINGS, ...(body as object) });
    }
    if (path === '/api/settings') return Response.json(DEFAULT_SETTINGS);
    if (path === '/api/repertoires') {
      return Response.json([{ id: 'b1', name: 'Black', side: 'black', moveCount: 0, dueCount: 0, coverage: 0 }]);
    }
    return Response.json({ error: 'Not found' }, { status: 404 });
  };
}
