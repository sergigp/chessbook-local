import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { routes } from '../../app/routes';
import { inProcessApi } from '../../testing/in-process-api';
import { renderScreen } from '../../testing/render-screen';
import { HomeScreen } from './home-screen';

describe('HomeScreen', () => {
  it('should list the repertoires with their saved moves', async () => {
    const api = await inProcessApi();
    await api.seed.settings({ onboarded: true });
    const white = await api.seed.repertoire('white', 'Italian');
    await api.seed.repertoire('black', 'Sicilian');
    await api.seed.line(white.id, '1.e4 e5 2.Nf3 Nc6 3.Bc4');

    renderScreen(<HomeScreen />);

    const italian = await screen.findByRole('link', { name: /Italian/ });
    const sicilian = screen.getByRole('link', { name: /Sicilian/ });
    expect({
      italian: within(italian).getByText(/saved|Not started/).textContent,
      sicilian: within(sicilian).getByText(/saved|Not started/).textContent,
    }).toEqual({ italian: '3 moves saved', sicilian: 'Not started' });
  });

  it('should create a repertoire and open it in the builder', async () => {
    const api = await inProcessApi();
    await api.seed.settings({ onboarded: true });
    const view = renderScreen(<HomeScreen />, { routes: { '/repertoires/:id/build': <p>Builder</p> } });

    await view.user.click(await screen.findByRole('button', { name: 'Add a repertoire' }));
    await view.user.type(screen.getByPlaceholderText('Sicilian Najdorf'), 'Caro-Kann');
    await view.user.click(screen.getByRole('button', { name: 'Create and start building' }));

    expect(await screen.findByText('Builder')).toBeDefined();
    expect({
      location: view.location().pathname,
      sent: api.requestsTo('POST', '/api/repertoires').map((request) => request.body),
    }).toEqual({ location: routes.build('id-1'), sent: [{ name: 'Caro-Kann', side: 'white' }] });
  });

  it('should send first-time users to onboarding', async () => {
    await inProcessApi();
    const view = renderScreen(<HomeScreen />, { routes: { '/onboarding': <p>Onboarding</p> } });

    expect(await screen.findByText('Onboarding')).toBeDefined();
    expect(view.location().pathname).toBe(routes.onboarding());
  });
});
