import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../ui/toast';
import { AutofillDialog } from './autofill-dialog';

interface RecordedRequest {
  readonly method: string;
  readonly path: string;
}

function recordingFetch(requests: RecordedRequest[]) {
  return async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const request = input instanceof Request ? input : new Request(new URL(String(input), 'http://localhost'), init);
    requests.push({ method: request.method, path: new URL(request.url).pathname });
    return Response.json({ added: 3, removed: 0, remaining: false });
  };
}

describe('AutofillDialog', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('should autofill a gap without saving the line to it as manual moves', async () => {
    const requests: RecordedRequest[] = [];
    vi.stubGlobal('fetch', recordingFetch(requests));
    const onClose = vi.fn();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ToastProvider>
          <AutofillDialog open onClose={onClose} repertoireId="white-1" gapEpd="gap-epd" target="after 1.e4 c5" />
        </ToastProvider>
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Autofill' }));

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(requests).toEqual([{ method: 'POST', path: '/api/repertoires/white-1/autofill' }]);
  });
});
