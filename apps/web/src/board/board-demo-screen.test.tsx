import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS } from '@chessbook/domain/settings/settings';
import { BoardDemoScreen } from './board-demo-screen';
import { isSoundEnabled, setSoundEnabled } from './sounds';

describe('BoardDemoScreen', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    setSoundEnabled(true);
  });

  it('should restore the sound setting when leaving the demo after muting it there', async () => {
    vi.stubGlobal('fetch', async () => Response.json({ ...DEFAULT_SETTINGS, sound: true }));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const view = render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <BoardDemoScreen />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    fireEvent.click(await screen.findByRole('switch', { name: /Sound/ }));
    const mutedInDemo = !isSoundEnabled();
    view.unmount();

    expect({ mutedInDemo, enabledAfterLeaving: isSoundEnabled() }).toEqual({
      mutedInDemo: true,
      enabledAfterLeaving: true,
    });
  });
});
