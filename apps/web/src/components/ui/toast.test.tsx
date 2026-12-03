import { render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { ToastProvider } from './toast';
import { useToast, type ToastOptions } from '../../hooks/use-toast';

describe('Toast', () => {
  it('should show a notice and hide it after its duration', async () => {
    const user = userEvent.setup();
    render(<Harness message="Saved" options={{ tone: 'success', duration: 30 }} />);

    await user.click(screen.getByRole('button', { name: 'Notify' }));
    const shown = screen.getByRole('status').textContent;

    await waitFor(() => expect(screen.getByRole('status').textContent).toBe(''));
    expect(shown).toBe('Saved');
  });

  it('should run the action and dismiss the notice', async () => {
    const user = userEvent.setup();
    const undone: string[] = [];
    render(
      <Harness message="Move removed" options={{ action: { label: 'Undo', onClick: () => undone.push('undo') } }} />,
    );

    await user.click(screen.getByRole('button', { name: 'Notify' }));
    await user.click(screen.getByRole('button', { name: 'Undo' }));

    expect({ undone, shown: screen.getByRole('status').textContent }).toEqual({ undone: ['undo'], shown: '' });
  });

  it('should keep only the three latest notices', async () => {
    const user = userEvent.setup();
    render(<Harness message="Saved" />);

    for (let index = 0; index < 4; index += 1) await user.click(screen.getByRole('button', { name: 'Notify' }));

    expect(screen.getByRole('status').textContent).toBe('SavedSavedSaved');
  });
});

function Harness({ message, options }: { readonly message: string; readonly options?: ToastOptions }) {
  return (
    <ToastProvider>
      <Notify message={message} options={options} />
    </ToastProvider>
  );
}

function Notify({ message, options }: { readonly message: string; readonly options?: ToastOptions }) {
  const toast = useToast();
  return (
    <button type="button" onClick={() => toast.show(message, options)}>
      Notify
    </button>
  );
}
