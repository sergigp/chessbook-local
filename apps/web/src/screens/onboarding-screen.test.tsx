import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { routes } from '../routes';
import { inProcessApi } from '../test-support/in-process-api';
import { renderScreen } from '../test-support/render';
import { OnboardingScreen } from './onboarding-screen';

const ENDPOINTS = ['GET /api/repertoires', 'GET /api/settings', 'PATCH /api/settings'];

describe('OnboardingScreen', () => {
  it('should let the user finish setup when no white repertoire exists', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    await api.seed.repertoire('black');
    const view = renderScreen(<OnboardingScreen />, { route: routes.onboarding(), routes: { '/': <p>Home</p> } });

    await view.user.click(screen.getByRole('button', { name: 'Continue' }));
    expect(
      await screen.findByText('You have no White repertoire yet. Create one from home to start building.'),
    ).toBeDefined();
    await view.user.click(screen.getByRole('button', { name: 'Finish setup' }));

    expect(await screen.findByText('Home')).toBeDefined();
    await waitFor(() => expect(api.requestsTo('PATCH', '/api/settings').at(-1)?.body).toEqual({ onboarded: true }));
  });

  it('should stay on the rating step and show the error when saving the rating fails', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    api.failRoute('PATCH', '/api/settings', 500, { error: 'Server unavailable' });
    const view = renderScreen(<OnboardingScreen />, { route: routes.onboarding() });

    await view.user.click(screen.getByRole('button', { name: 'Continue' }));

    expect(await screen.findByText('Server unavailable')).toBeDefined();
    expect({
      title: screen.queryByText('What’s your rating?') !== null,
      patches: api.requestsTo('PATCH', '/api/settings').length,
    }).toEqual({ title: true, patches: 1 });
  });
});
