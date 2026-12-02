import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { NumberStepper } from './number-stepper';

describe('NumberStepper', () => {
  it('should step the value within its bounds', async () => {
    const user = userEvent.setup();
    render(<Harness initial={2} min={1} max={3} />);

    await user.click(screen.getByRole('button', { name: 'Increase Effectiveness' }));
    const atMax = screen.getByRole('button', { name: 'Increase Effectiveness' }).hasAttribute('disabled');
    await user.click(screen.getByRole('button', { name: 'Decrease Effectiveness' }));
    await user.click(screen.getByRole('button', { name: 'Decrease Effectiveness' }));

    expect({
      atMax,
      value: screen.getByRole('status').textContent,
      atMin: screen.getByRole('button', { name: 'Decrease Effectiveness' }).hasAttribute('disabled'),
      description: screen.getByText('More wins').textContent,
    }).toEqual({ atMax: true, value: '1', atMin: true, description: 'More wins' });
  });

  it('should draw the value as pips and stop increasing when not allowed', () => {
    render(
      <NumberStepper
        label="Soundness"
        value={2}
        min={0}
        max={6}
        pips
        canIncrement={false}
        onChange={() => undefined}
      />,
    );

    const meter = screen.getByRole('meter');
    expect({
      value: meter.getAttribute('aria-valuenow'),
      max: meter.getAttribute('aria-valuemax'),
      pips: meter.children.length,
      increase: screen.getByRole('button', { name: 'Increase Soundness' }).hasAttribute('disabled'),
    }).toEqual({ value: '2', max: '6', pips: 6, increase: true });
  });
});

function Harness({ initial, min, max }: { readonly initial: number; readonly min: number; readonly max: number }) {
  const [value, setValue] = useState(initial);
  return (
    <NumberStepper
      label="Effectiveness"
      description="More wins"
      value={value}
      min={min}
      max={max}
      onChange={setValue}
    />
  );
}
