import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useStoredFlag } from './use-stored-flag';

describe('useStoredFlag', () => {
  it('should start from the initial value when nothing is stored', () => {
    const { result } = renderHook(() => useStoredFlag('builder.engine', true));

    expect(result.current[0]).toBe(true);
  });

  it('should ignore a stored value it does not know', () => {
    localStorage.setItem('chessbook.builder.engine', 'yes');

    const { result } = renderHook(() => useStoredFlag('builder.engine', true));

    expect(result.current[0]).toBe(true);
  });

  it('should remember a change for the next use', () => {
    const first = renderHook(() => useStoredFlag('builder.engine', true));
    act(() => first.result.current[1](false));
    first.unmount();

    const second = renderHook(() => useStoredFlag('builder.engine', true));

    expect({ now: first.result.current[0], later: second.result.current[0] }).toEqual({ now: false, later: false });
  });

  it('should keep the value in memory if storage is blocked', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const { result } = renderHook(() => useStoredFlag('builder.plans', false));

    act(() => result.current[1](true));

    expect(result.current[0]).toBe(true);
  });
});
