import { render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it } from 'vitest';
import { inProcessApi } from '../test-support/in-process-api';
import { renderApp } from '../test-support/render';
import { RouteErrorScreen } from './route-error-screen';

const ENDPOINTS = ['GET /api/practice/overview', 'GET /api/settings'];

describe('NotFoundScreen', () => {
  it('should show an unknown url inside the app shell', async () => {
    await inProcessApi({ endpoints: ENDPOINTS });
    renderApp('/foo');

    expect({
      title: (await screen.findByRole('heading', { name: 'Page not found' })).textContent,
      nav: screen.getByRole('navigation', { name: 'Main' }).textContent,
      home: screen.getByRole('button', { name: 'Back to home' }).textContent,
    }).toEqual({ title: 'Page not found', nav: 'PracticeTreeMy gamesSettings', home: 'Back to home' });
  });

  it('should show the message of an error thrown while rendering a screen', async () => {
    // no real screen throws while rendering, and `useRouteError` needs a data router: `renderScreen` has none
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
