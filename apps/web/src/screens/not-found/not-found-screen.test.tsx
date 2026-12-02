import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { appRoutes } from '../../app/app';
import { RouteErrorScreen } from './not-found-screen';

describe('NotFoundScreen', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('should show an unknown url inside the app shell', async () => {
    vi.stubGlobal('fetch', async () => Response.json({ error: 'offline' }, { status: 500 }));
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <RouterProvider router={createMemoryRouter(appRoutes, { initialEntries: ['/foo'] })} />
      </QueryClientProvider>,
    );

    expect({
      title: (await screen.findByRole('heading', { name: 'Page not found' })).textContent,
      nav: screen.getByRole('navigation', { name: 'Main' }).textContent,
      home: screen.getByRole('button', { name: 'Back to home' }).textContent,
    }).toEqual({ title: 'Page not found', nav: 'PracticeGamesSettings', home: 'Back to home' });
  });

  it('should show the message of an error thrown while rendering a screen', async () => {
    render(
      <RouterProvider
        router={createMemoryRouter([{ path: '/', element: <Broken />, errorElement: <RouteErrorScreen /> }])}
      />,
    );

    expect((await screen.findByText('tree exploded')).textContent).toBe('tree exploded');
  });
});

function Broken(): never {
  throw new Error('tree exploded');
}
