'use client';
import { DEFAULT_RADIUS_KM, type FuelId, type NavApp, type Place, type RadiusKm, type SearchMode } from '@jaugo/core';
import { useCallback, useEffect, useState } from 'react';
import { storage } from '@/adapters';

export interface Preferences {
  fuel: FuelId;
  radiusKm: RadiusKm;
  mode: SearchMode;
  navApp: NavApp | null;
  /** Ville choisie à la place de la position de l'appareil. */
  place: Place | null;
}

const DEFAULTS: Preferences = { fuel: 'gazole', radiusKm: DEFAULT_RADIUS_KM, mode: 'ahead', navApp: null, place: null };
const KEY = 'prefs:v1';

/** Préférences mémorisées sur l'appareil, sans compte. */
export function usePreferences() {
  const [prefs, setPrefs] = useState<Preferences>(DEFAULTS);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const saved = storage.get<Partial<Preferences>>(KEY);
    if (saved) setPrefs({ ...DEFAULTS, ...saved });
    setReady(true);
  }, []);

  const update = useCallback((patch: Partial<Preferences>) => {
    setPrefs((p) => {
      const next = { ...p, ...patch };
      storage.set(KEY, next);
      return next;
    });
  }, []);

  return { prefs, update, ready };
}
