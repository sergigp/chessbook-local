import { screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { inProcessApi } from '../testing/in-process-api';
import { renderScreen } from '../testing/render-screen';
import { BoardDemoScreen } from './board-demo-screen';
import { isSoundEnabled, setSoundEnabled } from './sounds';

describe('BoardDemoScreen', () => {
  afterEach(() => setSoundEnabled(true));

  it('should restore the sound setting when leaving the demo after muting it there', async () => {
    const api = await inProcessApi();
    await api.seed.settings({ sound: true });
    const view = renderScreen(<BoardDemoScreen />);

    await view.user.click(await screen.findByRole('switch', { name: /Sound/ }));
    const mutedInDemo = !isSoundEnabled();
    view.unmount();

    expect({ mutedInDemo, enabledAfterLeaving: isSoundEnabled() }).toEqual({
      mutedInDemo: true,
      enabledAfterLeaving: true,
    });
  });
});
