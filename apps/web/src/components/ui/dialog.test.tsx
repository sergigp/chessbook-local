import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { Dialog } from './dialog';

describe('Dialog', () => {
  it('should move focus inside when opened and give it back when closed', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const opener = screen.getByRole('button', { name: 'Open' });

    await user.click(opener);
    const focusedInside = document.activeElement === screen.getByRole('dialog', { name: 'Delete?' });
    await user.keyboard('{Escape}');

    expect({ focusedInside, open: screen.queryByRole('dialog'), focus: document.activeElement }).toEqual({
      focusedInside: true,
      open: null,
      focus: opener,
    });
  });

  it('should close when the backdrop is clicked but not when the panel is', async () => {
    const user = userEvent.setup();
    render(<Harness />);

    await user.click(screen.getByRole('button', { name: 'Open' }));
    await user.click(screen.getByText('Body text'));
    const afterPanelClick = screen.queryByRole('dialog') !== null;
    await user.click(screen.getByRole('presentation'));

    expect({ afterPanelClick, afterBackdropClick: screen.queryByRole('dialog') }).toEqual({
      afterPanelClick: true,
      afterBackdropClick: null,
    });
  });

  it('should show its description, body and footer', async () => {
    const user = userEvent.setup();
    render(<Harness />);

    await user.click(screen.getByRole('button', { name: 'Open' }));

    expect({
      description: screen.getByText('It cannot be undone.').textContent,
      body: screen.getByText('Body text').textContent,
      footer: screen.getByRole('button', { name: 'Confirm' }).textContent,
    }).toEqual({ description: 'It cannot be undone.', body: 'Body text', footer: 'Confirm' });
  });
});

function Harness() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Open
      </button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Delete?"
        description="It cannot be undone."
        footer={<button type="button">Confirm</button>}
      >
        <p>Body text</p>
      </Dialog>
    </>
  );
}
