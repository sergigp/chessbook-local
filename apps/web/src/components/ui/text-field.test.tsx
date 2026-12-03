import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { TextField } from './text-field';

function renderField(options: { value?: string; validate?: (value: string) => string | undefined } = {}) {
  const commits: string[] = [];
  function Harness() {
    const [value, setValue] = useState(options.value ?? 'Italian');
    return (
      <>
        <TextField
          label="Name"
          value={value}
          hint="Shown on the home screen"
          validate={options.validate}
          onCommit={(next) => commits.push(next)}
        />
        <button type="button" onClick={() => setValue('Renamed elsewhere')}>
          Rename elsewhere
        </button>
      </>
    );
  }
  render(<Harness />);
  return { commits, input: screen.getByRole('textbox', { name: 'Name' }) };
}

describe('TextField', () => {
  it('should commit the edited text on Enter', async () => {
    const { commits, input } = renderField();

    await userEvent.clear(input);
    await userEvent.type(input, 'Scotch{Enter}');

    expect(commits).toEqual(['Scotch']);
  });

  it('should commit the edited text on blur', async () => {
    const { commits, input } = renderField();

    await userEvent.type(input, ' Game');
    await userEvent.tab();

    expect(commits).toEqual(['Italian Game']);
  });

  it('should skip the commit if the text did not change', async () => {
    const { commits, input } = renderField();

    await userEvent.click(input);
    await userEvent.keyboard('{Enter}');
    await userEvent.tab();

    expect(commits).toEqual([]);
  });

  it('should restore the saved text on Escape', async () => {
    const { commits, input } = renderField();

    await userEvent.type(input, ' Game{Escape}{Enter}');

    expect({ value: (input as HTMLInputElement).value, commits }).toEqual({ value: 'Italian', commits: [] });
  });

  it('should show the validation error instead of the hint and block the commit', async () => {
    const { commits, input } = renderField({ validate: (value) => (value.trim() ? undefined : 'Name required') });

    await userEvent.clear(input);
    await userEvent.keyboard('{Enter}');

    expect({
      error: screen.queryByText('Name required') !== null,
      hint: screen.queryByText('Shown on the home screen'),
      invalid: input.getAttribute('aria-invalid'),
      commits,
    }).toEqual({ error: true, hint: null, invalid: 'true', commits: [] });
  });

  it('should show the new value when it changes elsewhere', async () => {
    const { input } = renderField();

    await userEvent.type(input, ' draft');
    await userEvent.click(screen.getByRole('button', { name: 'Rename elsewhere' }));

    expect((input as HTMLInputElement).value).toBe('Renamed elsewhere');
  });
});
