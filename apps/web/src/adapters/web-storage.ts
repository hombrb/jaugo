import type { KeyValueStorage } from '@jaugo/core';

const PREFIX = 'jaugo:';

/** localStorage, avec repli silencieux (navigation privée, stockage bloqué). */
export const webStorage: KeyValueStorage = {
  get<T>(key: string): T | null {
    try {
      const raw = localStorage.getItem(PREFIX + key);
      return raw === null ? null : (JSON.parse(raw) as T);
    } catch {
      return null;
    }
  },
  set<T>(key: string, value: T) {
    try {
      localStorage.setItem(PREFIX + key, JSON.stringify(value));
    } catch {
      /* stockage indisponible */
    }
  },
  remove(key: string) {
    try {
      localStorage.removeItem(PREFIX + key);
    } catch {
      /* stockage indisponible */
    }
  },
};
