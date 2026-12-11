import { act, render, screen } from '@testing-library/react-native';

import ProfileScreen from '@/app/(tabs)/profile';
import { STORAGE_KEYS } from '@/config/storageKeys';
import type { Repository } from '@/storage/repository';
import { loadInstallId, useInstallIdStore } from '@/state/install-id-store';

function memoryRepo(initial: Record<string, string> = {}): Repository {
  const data = new Map(Object.entries(initial));
  return {
    getItem: async (k) => data.get(k) ?? null,
    setItem: async (k, v) => {
      data.set(k, v);
    },
    removeItem: async (k) => {
      data.delete(k);
    },
  };
}

beforeEach(() => {
  useInstallIdStore.setState({ installId: null });
});

describe('install id store', () => {
  it('loadInstallId puts the saved id in the store', async () => {
    const id = await loadInstallId(memoryRepo({ [STORAGE_KEYS.installId]: 'saved' }));
    expect(id).toBe('saved');
    expect(useInstallIdStore.getState().installId).toBe('saved');
  });

  it('Profile renders the install id once loaded', async () => {
    await render(<ProfileScreen />);
    expect(screen.getByTestId('install-id')).toHaveTextContent('');
    await act(async () => {
      useInstallIdStore.setState({ installId: 'abc-123' });
    });
    expect(screen.getByTestId('install-id')).toHaveTextContent('abc-123');
  });
});
