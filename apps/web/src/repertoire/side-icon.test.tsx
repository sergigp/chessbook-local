import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SideIcon } from './side-icon';

describe('SideIcon', () => {
  it('should name the repertoire side', () => {
    render(
      <>
        <SideIcon side="white" />
        <SideIcon side="black" size={40} />
      </>,
    );

    expect(screen.getAllByRole('img').map((icon) => icon.getAttribute('aria-label'))).toEqual([
      'white repertoire',
      'black repertoire',
    ]);
  });
});
