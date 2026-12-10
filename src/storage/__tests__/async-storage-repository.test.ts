import AsyncStorage from '@react-native-async-storage/async-storage';

import { createAsyncStorageRepository } from '@/storage/async-storage-repository';

// Official in-memory mock shipped with async-storage v2.x (jest.mock factories cannot use ES imports).
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

describe('AsyncStorage repository', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  it('returns null for a key that was never set', async () => {
    const repo = createAsyncStorageRepository();
    expect(await repo.getItem('missing')).toBeNull();
  });

  it('round-trips a string through AsyncStorage', async () => {
    const repo = createAsyncStorageRepository();
    await repo.setItem('k', 'hello');
    expect(await repo.getItem('k')).toBe('hello');
    // It really went through AsyncStorage, under the same key.
    expect(await AsyncStorage.getItem('k')).toBe('hello');
  });

  it('overwrites an existing value', async () => {
    const repo = createAsyncStorageRepository();
    await repo.setItem('k', 'one');
    await repo.setItem('k', 'two');
    expect(await repo.getItem('k')).toBe('two');
  });

  it('removes a key', async () => {
    const repo = createAsyncStorageRepository();
    await repo.setItem('k', 'v');
    await repo.removeItem('k');
    expect(await repo.getItem('k')).toBeNull();
    expect(await AsyncStorage.getItem('k')).toBeNull();
  });

  it('sees values written to AsyncStorage by someone else', async () => {
    await AsyncStorage.setItem('k', 'external');
    expect(await createAsyncStorageRepository().getItem('k')).toBe('external');
  });
});
