'use client';
import type { Place } from '@jaugo/core';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';

/** Villes correspondant à la saisie (délai de 200 ms entre deux frappes). */
export function usePlaceSearch(query: string) {
  const [state, setState] = useState<{ places: Place[]; loading: boolean; error: string | null }>({ places: [], loading: false, error: null });
  const q = query.trim();
  useEffect(() => {
    if (q.length < 2) {
      setState({ places: [], loading: false, error: null });
      return;
    }
    const ctrl = new AbortController();
    setState((s) => ({ ...s, loading: true, error: null }));
    const t = setTimeout(() => {
      api
        .places(q, { signal: ctrl.signal })
        .then((r) => setState({ places: r.places, loading: false, error: null }))
        .catch((e: unknown) => {
          if (!ctrl.signal.aborted) setState({ places: [], loading: false, error: e instanceof Error ? e.message : 'Erreur' });
        });
    }, 200);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q]);
  return state;
}
