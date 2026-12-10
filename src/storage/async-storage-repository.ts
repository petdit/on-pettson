import AsyncStorage from '@react-native-async-storage/async-storage';

import type { Repository } from '@/storage/repository';

/** Repository backed by AsyncStorage (localStorage on web, key kept verbatim). */
export function createAsyncStorageRepository(): Repository {
  return {
    getItem: (key) => AsyncStorage.getItem(key),
    setItem: (key, value) => AsyncStorage.setItem(key, value),
    removeItem: (key) => AsyncStorage.removeItem(key),
  };
}

/** The app's shared repository instance. */
export const repository: Repository = createAsyncStorageRepository();
