import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

/** Stockage objet minimal (R2, système de fichiers, mémoire). */
export interface BlobStore {
  get(key: string): Promise<string | null>;
  put(key: string, body: string): Promise<void>;
}

export function fsStore(root: string): BlobStore {
  return {
    async get(key) {
      try {
        return await readFile(join(root, key), 'utf8');
      } catch {
        return null;
      }
    },
    async put(key, body) {
      const file = join(root, key);
      await mkdir(dirname(file), { recursive: true });
      await writeFile(file, body);
    },
  };
}

export function memoryStore(initial: Record<string, string> = {}): BlobStore & { data: Map<string, string>; puts: string[] } {
  const data = new Map(Object.entries(initial));
  const puts: string[] = [];
  return {
    data,
    puts,
    get: async (key) => data.get(key) ?? null,
    put: async (key, body) => {
      puts.push(key);
      data.set(key, body);
    },
  };
}
