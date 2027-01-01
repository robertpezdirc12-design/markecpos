import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useIdleLock } from '../src/hooks/useIdleLock';

describe('useIdleLock', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('zaklene zaslon po izteku nastavljenega časa neaktivnosti', () => {
    const onIdle = vi.fn();
    renderHook(() => useIdleLock(true, 5, onIdle));

    act(() => {
      vi.advanceTimersByTime(4 * 60 * 1000 + 59 * 1000);
    });
    expect(onIdle).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(onIdle).toHaveBeenCalledTimes(1);
  });

  it('ponastavi časovnik ob aktivnosti uporabnika', () => {
    const onIdle = vi.fn();
    renderHook(() => useIdleLock(true, 5, onIdle));

    act(() => {
      vi.advanceTimersByTime(4 * 60 * 1000);
      window.dispatchEvent(new Event('keydown'));
      vi.advanceTimersByTime(4 * 60 * 1000);
    });
    expect(onIdle).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(60 * 1000);
    });
    expect(onIdle).toHaveBeenCalledTimes(1);
  });

  it('ne sproži zaklepanja kadar je onemogočeno ali timeout 0', () => {
    const onIdle = vi.fn();
    const { rerender } = renderHook(
      ({ enabled, minutes }) => useIdleLock(enabled, minutes, onIdle),
      { initialProps: { enabled: true, minutes: 0 } }
    );

    act(() => {
      vi.advanceTimersByTime(60 * 60 * 1000);
    });
    expect(onIdle).not.toHaveBeenCalled();

    rerender({ enabled: false, minutes: 5 });
    act(() => {
      vi.advanceTimersByTime(60 * 60 * 1000);
    });
    expect(onIdle).not.toHaveBeenCalled();
  });
});
