import { render, screen } from '@testing-library/react-native';

import LogScreen from '@/app/(tabs)/log';
import TodayScreen from '@/app/(tabs)/index';
import ProfileScreen from '@/app/(tabs)/profile';
import ShopScreen from '@/app/(tabs)/shop';

// The Log tab reads the app stores, which import AsyncStorage: use its official in-memory mock.
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const cases = [
  { name: 'today', title: 'Today', Screen: TodayScreen },
  { name: 'log', title: 'Log', Screen: LogScreen },
  { name: 'shop', title: 'Shop', Screen: ShopScreen },
  { name: 'profile', title: 'Profile', Screen: ProfileScreen },
] as const;

describe('tab placeholder screens', () => {
  it.each(cases)('$name renders its title as a heading', async ({ name, title, Screen }) => {
    await render(<Screen />);
    const heading = screen.getByTestId(`screen-title-${name}`);
    expect(heading).toHaveTextContent(title);
    expect(screen.getByRole('heading', { name: title })).toBeTruthy();
  });

  it.each(cases)('$name placeholder copy never hardcodes "bro"', async ({ Screen }) => {
    await render(<Screen />);
    expect(screen.queryByText(/\bbro\b/i)).toBeNull();
  });
});
