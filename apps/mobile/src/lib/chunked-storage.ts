/**
 * Supabase auth storage on top of a small key/value secure store.
 *
 * SecureStore values should stay under ~2 KB, and a Supabase session (JWTs + user) is often larger,
 * so each value is split into chunks: `<key>` holds the chunk count, `<key>.0`, `<key>.1`… the data.
 * Keys are sanitised because SecureStore only accepts [A-Za-z0-9._-].
 *
 * No React Native imports here, so it is unit-tested with an in-memory backend.
 */
export interface SecureBackend {
  getItemAsync(key: string): Promise<string | null>;
  setItemAsync(key: string, value: string): Promise<void>;
  deleteItemAsync(key: string): Promise<void>;
}

export interface AuthStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

export const CHUNK_SIZE = 1800;
const MAX_CHUNKS = 64;

export const safeKey = (key: string) => key.replace(/[^A-Za-z0-9._-]/g, "_");

export function createChunkedStorage(backend: SecureBackend, chunkSize = CHUNK_SIZE): AuthStorage {
  const countOf = async (k: string) => {
    const raw = await backend.getItemAsync(k);
    const n = raw === null ? 0 : Number.parseInt(raw, 10);
    return Number.isFinite(n) && n > 0 && n <= MAX_CHUNKS ? n : 0;
  };
  const clearChunks = async (k: string, from: number, to: number) => {
    for (let i = from; i < to; i++) await backend.deleteItemAsync(`${k}.${i}`);
  };

  return {
    async getItem(key) {
      const k = safeKey(key);
      const n = await countOf(k);
      if (n === 0) return null;
      let out = "";
      for (let i = 0; i < n; i++) {
        const part = await backend.getItemAsync(`${k}.${i}`);
        if (part === null) return null; // incomplete write: treat as signed out
        out += part;
      }
      return out;
    },
    async setItem(key, value) {
      const k = safeKey(key);
      const before = await countOf(k);
      const n = Math.max(1, Math.ceil(value.length / chunkSize));
      if (n > MAX_CHUNKS) throw new Error("Value too large for secure storage.");
      for (let i = 0; i < n; i++) await backend.setItemAsync(`${k}.${i}`, value.slice(i * chunkSize, (i + 1) * chunkSize));
      await backend.setItemAsync(k, String(n));
      await clearChunks(k, n, before);
    },
    async removeItem(key) {
      const k = safeKey(key);
      const n = await countOf(k);
      await backend.deleteItemAsync(k);
      await clearChunks(k, 0, n);
    },
  };
}
