import { render, screen } from '@testing-library/react-native';

import LogScreen from '@/app/log';
import TodayScreen from '@/app/index';
import ProfileScreen from '@/app/profile';
import ShopScreen from '@/app/shop';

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
