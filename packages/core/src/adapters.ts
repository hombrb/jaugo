/**
 * Interfaces des adaptateurs de plateforme. Implémentées une fois pour le web
 * (apps/web/src/adapters) et plus tard pour Expo (apps/mobile).
 */
import type { PositionFix } from './heading';

export type GeolocationErrorCode = 'denied' | 'unavailable' | 'timeout' | 'unsupported';

export interface GeolocationAdapter {
  /** Démarre le suivi. Renvoie une fonction d'arrêt. */
  watch(onFix: (fix: PositionFix) => void, onError: (code: GeolocationErrorCode) => void): () => void;
}

export interface KeyValueStorage {
  get<T>(key: string): T | null;
  set<T>(key: string, value: T): void;
  remove(key: string): void;
}

export interface HapticsAdapter {
  tap(): void;
}
