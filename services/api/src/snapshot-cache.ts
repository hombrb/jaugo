import type { Snapshot } from '@jaugo/core';

export interface SnapshotStore {
  /** Identifiant léger de la version courante (generatedAt), ou null. */
  version(): Promise<string | null>;
  read(): Promise<Snapshot | null>;
  write(snapshot: Snapshot): Promise<void>;
}

/**
 * Garde le snapshot parsé en mémoire et ne relit le stockage que si sa version
 * a changé (vérification au plus toutes les `checkEveryMs`).
 */
export function cachedLoader(store: SnapshotStore, checkEveryMs = 60_000, clock = () => Date.now()) {
  let cached: Snapshot | null = null;
  let checkedAt = 0;
  let inflight: Promise<Snapshot | null> | null = null;

  return async function load(): Promise<Snapshot | null> {
    if (cached && clock() - checkedAt < checkEveryMs) return cached;
    inflight ??= (async () => {
      try {
        const version = await store.version();
        checkedAt = clock();
        if (!version) return cached;
        if (cached?.generatedAt !== version) cached = (await store.read()) ?? cached;
        return cached;
      } finally {
        inflight = null;
      }
    })();
    return inflight;
  };
}
