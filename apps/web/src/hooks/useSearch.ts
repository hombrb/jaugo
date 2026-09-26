'use client';
import { distanceKm, angleDiffDeg, type FuelId, type LatLon, type SearchMode } from '@jaugo/core';
import type { SearchResponse } from '@jaugo/api';
import { useEffect, useRef, useState } from 'react';
import { storage } from '@/adapters';
import { api } from '@/lib/api';

export interface SearchInput {
  position: LatLon | null;
  heading: number | null;
  speedKmh: number;
  fuel: FuelId;
  radiusKm: number;
  mode: SearchMode;
}

export interface SearchState {
  data: SearchResponse | null;
  /** Position utilisée pour la réponse affichée. */
  origin: LatLon | null;
  loading: boolean;
  error: string | null;
  /** Données issues du cache local (hors ligne ou API en panne). */
  offline: boolean;
  /** Date de la réponse affichée (ms). */
  fetchedAt: number | null;
}

interface CachedSearch {
  response: SearchResponse;
  origin: LatLon;
  fetchedAt: number;
}

const CACHE_KEY = 'last-search:v1';
const MIN_MOVE_KM = 0.5;
const MIN_TURN_DEG = 30;
const MIN_INTERVAL_MS = 15_000;

/**
 * Relance la recherche quand les paramètres changent, ou quand le conducteur a bougé
 * de plus de 500 m / tourné de plus de 30° (au plus toutes les 15 s).
 */
export function useSearch(input: SearchInput, enabled = true): SearchState & { retry: () => void } {
  const [state, setState] = useState<SearchState>({
    data: null,
    origin: null,
    loading: false,
    error: null,
    offline: false,
    fetchedAt: null,
  });
  const last = useRef<{ key: string; pos: LatLon; heading: number | null; at: number } | null>(null);
  const cacheLoaded = useRef(false);
  const [nonce, setNonce] = useState(0);

  // Mode dégradé : derniers résultats connus affichés immédiatement.
  useEffect(() => {
    if (cacheLoaded.current) return;
    cacheLoaded.current = true;
    const cached = storage.get<CachedSearch>(CACHE_KEY);
    if (cached) {
      setState((s) =>
        s.data ? s : { ...s, data: cached.response, origin: cached.origin, fetchedAt: cached.fetchedAt, offline: true },
      );
    }
  }, []);

  const { position, heading, speedKmh, fuel, radiusKm, mode } = input;
  const key = `${fuel}|${radiusKm}|${mode}`;

  useEffect(() => {
    if (!enabled || !position) return;
    const prev = last.current;
    const now = Date.now();
    if (prev && prev.key === key) {
      const moved = distanceKm(prev.pos, position);
      const turned =
        heading !== null && prev.heading !== null ? Math.abs(angleDiffDeg(prev.heading, heading)) : heading !== prev.heading ? 180 : 0;
      if (moved < MIN_MOVE_KM && turned < MIN_TURN_DEG) return;
      if (now - prev.at < MIN_INTERVAL_MS) return;
    }
    last.current = { key, pos: position, heading, at: now };

    const ctrl = new AbortController();
    let settled = false;
    setState((s) => ({ ...s, loading: true, error: null }));
    api
      .search({ lat: position.lat, lon: position.lon, fuel, radiusKm, heading, mode, speedKmh }, { signal: ctrl.signal })
      .then((response) => {
        settled = true;
        const fetchedAt = Date.now();
        storage.set<CachedSearch>(CACHE_KEY, { response, origin: position, fetchedAt });
        setState({ data: response, origin: position, loading: false, error: null, offline: false, fetchedAt });
      })
      .catch((e: unknown) => {
        if (ctrl.signal.aborted) return;
        settled = true;
        last.current = null; // permet de réessayer au prochain changement
        const message = e instanceof Error ? e.message : 'Erreur réseau';
        setState((s) => ({ ...s, loading: false, error: message, offline: Boolean(s.data) }));
      });
    return () => {
      ctrl.abort();
      // Requête annulée avant sa réponse (ex. rafale de positions juste après l'autorisation) :
      // elle ne compte pas comme faite, sinon le seuil de 500 m bloquerait la suivante.
      if (!settled) last.current = prev;
    };
  }, [enabled, position, heading, speedKmh, fuel, radiusKm, mode, key, nonce]);

  const retry = () => {
    last.current = null;
    setNonce((n) => n + 1);
  };
  return { ...state, retry };
}

