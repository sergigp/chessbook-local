import { screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { inProcessApi } from '../test-support/in-process-api';
import { renderScreen } from '../test-support/render';
import { BoardDemoScreen } from './board-demo-screen';
import { isSoundEnabled, setSoundEnabled } from '../adapters/sounds';
import { routes } from '../routes';

const ENDPOINTS = ['GET /api/settings'];

describe('BoardDemoScreen', () => {
  afterEach(() => setSoundEnabled(true));

  it('should restore the sound setting when leaving the demo after muting it there', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    await api.seed.settings({ sound: true });
    const view = renderScreen(<BoardDemoScreen />, { route: routes.boardDemo() });

    await view.user.click(await screen.findByRole('switch', { name: /Sound/ }));
    const mutedInDemo = !isSoundEnabled();
    view.unmount();

    expect({ mutedInDemo, enabledAfterLeaving: isSoundEnabled() }).toEqual({
      mutedInDemo: true,
      enabledAfterLeaving: true,
    });
  });

  it('should open the settings from the empty state', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    await api.seed.settings({ sound: true });
    const view = renderScreen(<BoardDemoScreen />, {
      route: routes.boardDemo(),
      routes: { [routes.settings()]: <p>Settings screen</p> },
    });

    await view.user.click(await screen.findByRole('button', { name: 'Open settings' }));

    await screen.findByText('Settings screen');
    expect(view.location().pathname).toEqual(routes.settings());
  });
});
