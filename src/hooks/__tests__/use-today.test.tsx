import { act, render, renderHook, screen } from '@testing-library/react-native';

import ProfileScreen from '@/app/(tabs)/profile';
import { TODAY_REFRESH_MS } from '@/config/tuning';
import { useToday } from '@/hooks/use-today';

// Profile reads the app's Log stores, which import AsyncStorage: use its official in-memory mock.
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

// Real rollover: Jest's modern fake timers move Date and fire intervals together.
describe('useToday', () => {
  beforeEach(() => {
    jest.useFakeTimers({ now: new Date(2026, 2, 1, 23, 59) }); // 23:59 local
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it('returns the local date and rolls over at local midnight', async () => {
    const { result } = await renderHook(() => useToday());
    expect(result.current).toBe('2026-03-01');

    await act(async () => {
      jest.advanceTimersByTime(2 * 60 * 1000);
    });
    expect(result.current).toBe('2026-03-02');
  });

  it('stays on the same date before midnight', async () => {
    const { result } = await renderHook(() => useToday());
    await act(async () => {
      jest.advanceTimersByTime(30 * 1000); // 23:59:30
    });
    expect(result.current).toBe('2026-03-01');
  });

  it('refreshes often enough to catch the rollover within 2 minutes', () => {
    expect(TODAY_REFRESH_MS).toBeGreaterThan(0);
    expect(TODAY_REFRESH_MS).toBeLessThanOrEqual(60 * 1000);
  });

  it('stops its timer on unmount', async () => {
    const setSpy = jest.spyOn(global, 'setInterval');
    const clearSpy = jest.spyOn(global, 'clearInterval');
    const { unmount } = await renderHook(() => useToday());
    const ours = setSpy.mock.results
      .filter((_, i) => setSpy.mock.calls[i][1] === TODAY_REFRESH_MS)
      .map((r) => r.value);
    expect(ours).toHaveLength(1);
    await unmount();
    expect(clearSpy).toHaveBeenCalledWith(ours[0]);
    setSpy.mockRestore();
    clearSpy.mockRestore();
  });

  it('Profile shows today and updates when the date rolls over while open', async () => {
    await render(<ProfileScreen />);
    expect(screen.getByTestId('today-date')).toHaveTextContent('2026-03-01');

    await act(async () => {
      jest.advanceTimersByTime(2 * 60 * 1000);
    });
    expect(screen.getByTestId('today-date')).toHaveTextContent('2026-03-02');
  });
});
