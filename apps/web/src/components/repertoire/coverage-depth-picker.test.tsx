import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { CoverageDepthPicker } from './coverage-depth-picker';

function renderPicker(value: number | undefined, globalThreshold?: number) {
  const changes: (number | undefined)[] = [];
  render(
    <CoverageDepthPicker
      value={value}
      globalThreshold={globalThreshold}
      onChange={(threshold) => changes.push(threshold)}
    />,
  );
  return changes;
}

function checked(): string[] {
  return screen
    .getAllByRole('radio')
    .filter((radio) => radio.getAttribute('aria-checked') === 'true')
    .map((radio) => radio.textContent);
}

describe('CoverageDepthPicker', () => {
  it('should select the preset of the current threshold', () => {
    renderPicker(1 / 300);

    expect({ options: screen.getAllByRole('radio').length, checked: checked() }).toEqual({
      options: 6,
      checked: ['Tournament ready1 in 300 gamesReady for the sidelines strong opponents choose.'],
    });
  });

  it('should choose a preset threshold', async () => {
    const changes = renderPicker(1 / 150);

    await userEvent.click(screen.getByRole('radio', { name: /Expert/ }));

    expect(changes).toEqual([1 / 600]);
  });

  it('should follow the global setting when the repertoire has none', async () => {
    const changes = renderPicker(undefined, 1 / 200);

    const selected = checked();
    await userEvent.click(screen.getByRole('radio', { name: /Standard/ }));
    await userEvent.click(screen.getByRole('radio', { name: /Use my global setting/ }));

    expect({ selected, changes }).toEqual({
      selected: ['Use my global setting1 in 200 gamesFollows the coverage depth in Settings.'],
      changes: [1 / 150, undefined],
    });
  });

  it('should show a custom threshold and keep it when clicked', async () => {
    const changes = renderPicker(1 / 250);

    await userEvent.click(screen.getByRole('radio', { name: /Custom/ }));

    expect({ checked: checked(), changes }).toEqual({ checked: ['Custom1 in 250 games'], changes: [] });
  });
});
