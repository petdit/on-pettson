// The only door to persisted storage. Run 2 swaps the implementation for Supabase.
// The shape matches zustand's StateStorage, so a store can persist through it with
// `createJSONStorage(() => repository)`.
export interface Repository {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}
