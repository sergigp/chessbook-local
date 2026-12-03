import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { Tabs } from './tabs';
import { Segmented } from './segmented';

describe('Tabs', () => {
  it('should select a tab on click and show its count', async () => {
    const user = userEvent.setup();
    render(<TabsHarness />);

    await user.click(screen.getByRole('tab', { name: /Gaps/ }));

    expect(
      screen.getAllByRole('tab').map((tab) => [tab.textContent, tab.getAttribute('aria-selected'), tab.tabIndex]),
    ).toEqual([
      ['Mistakes2', 'false', -1],
      ['Gaps5', 'true', 0],
      ['Performance', 'false', -1],
    ]);
  });

  it('should move between tabs with the arrow keys, wrapping around', async () => {
    const user = userEvent.setup();
    render(<TabsHarness />);

    screen.getByRole('tab', { name: /Mistakes/ }).focus();
    await user.keyboard('{ArrowLeft}');
    const wrapped = document.activeElement?.textContent;
    await user.keyboard('{ArrowRight}');
    const next = document.activeElement?.textContent;
    await user.keyboard('{ArrowDown}');

    expect({
      wrapped,
      next,
      selected: screen.getByRole('tab', { selected: true }).textContent,
    }).toEqual({ wrapped: 'Performance', next: 'Mistakes2', selected: 'Mistakes2' });
  });

  it('should move between segments with the arrow keys', async () => {
    const user = userEvent.setup();
    render(<SegmentedHarness />);

    screen.getByRole('radio', { name: 'White' }).focus();
    await user.keyboard('{ArrowRight}');

    expect({
      checked: screen.getByRole('radio', { checked: true }).textContent,
      focused: document.activeElement?.textContent,
    }).toEqual({ checked: 'Black', focused: 'Black' });
  });
});

function TabsHarness() {
  const [tab, setTab] = useState<'mistakes' | 'gaps' | 'performance'>('mistakes');
  return (
    <Tabs
      label="Review"
      value={tab}
      onChange={setTab}
      items={[
        { id: 'mistakes', label: 'Mistakes', count: 2 },
        { id: 'gaps', label: 'Gaps', count: 5 },
        { id: 'performance', label: 'Performance' },
      ]}
    />
  );
}

function SegmentedHarness() {
  const [side, setSide] = useState<'white' | 'black'>('white');
  return (
    <Segmented
      label="Side"
      value={side}
      onChange={setSide}
      options={[
        { id: 'white', label: 'White' },
        { id: 'black', label: 'Black' },
      ]}
    />
  );
}
