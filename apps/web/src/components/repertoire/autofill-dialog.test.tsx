import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { inProcessApi } from '../../test-support/in-process-api';
import { renderScreen } from '../../test-support/render';
import { AutofillDialog } from './autofill-dialog';

const ENDPOINTS = ['POST /api/repertoires/:id/autofill'];

describe('AutofillDialog', () => {
  it('should autofill a gap without saving the line to it as manual moves', async () => {
    const api = await inProcessApi({ endpoints: ENDPOINTS });
    // the real autofill needs explorer data for a real gap; this test is about what the dialog sends
    api.overrideRoute('POST', '/api/repertoires/:id/autofill', () =>
      Response.json({ added: 3, removed: 0, remaining: false }),
    );
    let closed = false;
    const view = renderScreen(
      <AutofillDialog
        open
        onClose={() => (closed = true)}
        repertoireId="white-1"
        gapEpd="gap-epd"
        target="after 1.e4 c5"
      />,
    );

    await view.user.click(screen.getByRole('button', { name: 'Autofill' }));

    await waitFor(() => expect(closed).toBe(true));
    expect(api.requests.map(({ method, path }) => ({ method, path }))).toEqual([
      { method: 'POST', path: '/api/repertoires/white-1/autofill' },
    ]);
  });
});
