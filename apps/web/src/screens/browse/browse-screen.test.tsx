import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { routes } from '../../app/routes';
import { inProcessApi } from '../../testing/in-process-api';
import { renderScreen } from '../../testing/render-screen';
import { BrowseScreen } from './browse-screen';

describe('BrowseScreen', () => {
  it('should show a load error instead of the empty state when the tree request fails', async () => {
    const api = await inProcessApi();
    const white = await api.seed.repertoire('white');
    api.failRoute('GET', '/api/repertoires/:id/tree', 500, { error: 'database is locked' });

    renderScreen(<BrowseScreen />, { route: routes.browse(white.id), path: '/repertoires/:id/browse' });

    expect(await screen.findByText('Could not load this repertoire')).toBeDefined();
    expect(screen.queryByText('Nothing saved yet')).toBeNull();
  });
});
