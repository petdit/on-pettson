import { STORAGE_KEYS } from '@/config/storageKeys';
import { ensureInstallId, generateInstallId } from '@/storage/install-id';
import type { Repository } from '@/storage/repository';

/** In-memory fake: the unit under test is ensureInstallId, not storage. */
function memoryRepo(initial: Record<string, string> = {}): Repository & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: async (key) => data.get(key) ?? null,
    setItem: async (key, value) => {
      data.set(key, value);
    },
    removeItem: async (key) => {
      data.delete(key);
    },
  };
}

describe('ensureInstallId', () => {
  it('generates and saves an id on first launch', async () => {
    const repo = memoryRepo();
    const makeId = jest.fn(() => 'id-1');
    const id = await ensureInstallId(repo, makeId);
    expect(id).toBe('id-1');
    expect(makeId).toHaveBeenCalledTimes(1);
    expect(repo.data.get(STORAGE_KEYS.installId)).toBe('id-1');
  });

  it('reuses the saved id on later launches', async () => {
    const repo = memoryRepo();
    let n = 0;
    const makeId = jest.fn(() => `id-${++n}`);
    const first = await ensureInstallId(repo, makeId);
    const second = await ensureInstallId(repo, makeId);
    const third = await ensureInstallId(repo, makeId);
    expect(first).toBe('id-1');
    expect(second).toBe('id-1');
    expect(third).toBe('id-1');
    expect(makeId).toHaveBeenCalledTimes(1);
  });

  it('never regenerates over an existing saved id', async () => {
    const repo = memoryRepo({ [STORAGE_KEYS.installId]: 'already-here' });
    const makeId = jest.fn(() => 'new');
    expect(await ensureInstallId(repo, makeId)).toBe('already-here');
    expect(makeId).not.toHaveBeenCalled();
    expect(repo.data.get(STORAGE_KEYS.installId)).toBe('already-here');
  });

  it('treats an empty saved value as missing', async () => {
    const repo = memoryRepo({ [STORAGE_KEYS.installId]: '' });
    expect(await ensureInstallId(repo, () => 'fresh')).toBe('fresh');
    expect(repo.data.get(STORAGE_KEYS.installId)).toBe('fresh');
  });
});

describe('generateInstallId', () => {
  const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

  it('formats injected random bytes as a v4 uuid', () => {
    const bytes = (n: number) => new Uint8Array(n).fill(0xff);
    expect(generateInstallId(bytes)).toBe('ffffffff-ffff-4fff-bfff-ffffffffffff');
    const zeros = (n: number) => new Uint8Array(n);
    expect(generateInstallId(zeros)).toBe('00000000-0000-4000-8000-000000000000');
  });

  it('produces distinct uuid-shaped ids with the default randomness', () => {
    const a = generateInstallId();
    const b = generateInstallId();
    expect(a).toMatch(UUID_V4);
    expect(b).toMatch(UUID_V4);
    expect(a).not.toBe(b);
  });
});
