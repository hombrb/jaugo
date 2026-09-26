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
  const inflight = useRef<AbortController | null>(null);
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

    // On n'annule la requête en cours que pour en lancer une nouvelle : une position qui ne justifie pas
    // de recherche (iOS en émet environ une par seconde) ne doit pas l'interrompre, sinon aucune
    // réponse n'arrive tant que les positions tombent plus vite que l'API ne répond.
    inflight.current?.abort();
    const ctrl = new AbortController();
    inflight.current = ctrl;
    setState((s) => ({ ...s, loading: true, error: null }));
    api
      .search({ lat: position.lat, lon: position.lon, fuel, radiusKm, heading, mode, speedKmh }, { signal: ctrl.signal })
      .then((response) => {
        if (ctrl.signal.aborted) return;
        inflight.current = null;
        const fetchedAt = Date.now();
        storage.set<CachedSearch>(CACHE_KEY, { response, origin: position, fetchedAt });
        setState({ data: response, origin: position, loading: false, error: null, offline: false, fetchedAt });
      })
      .catch((e: unknown) => {
        if (ctrl.signal.aborted) return;
        inflight.current = null;
        last.current = null; // permet de réessayer au prochain changement
        const message = e instanceof Error ? e.message : 'Erreur réseau';
        setState((s) => ({ ...s, loading: false, error: message, offline: Boolean(s.data) }));
      });
  }, [enabled, position, heading, speedKmh, fuel, radiusKm, mode, key, nonce]);

  // Désactivation ou démontage : on annule la requête en cours, qui ne compte alors pas comme faite.
  useEffect(() => {
    if (!enabled) return;
    return () => {
      if (!inflight.current) return;
      inflight.current.abort();
      inflight.current = null;
      last.current = null;
    };
  }, [enabled]);

  const retry = () => {
    last.current = null;
    setNonce((n) => n + 1);
  };
  return { ...state, retry };
}

