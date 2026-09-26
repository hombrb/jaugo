'use client';
import type { StationHistoryResponse } from '@jaugo/api';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';

/** Historique journalier des prix d'une station (tous carburants). */
export function useStationHistory(id: string | null) {
  const [state, setState] = useState<{ data: StationHistoryResponse | null; error: string | null; loading: boolean }>({
    data: null,
    error: null,
    loading: false,
  });
  useEffect(() => {
    if (!id) {
      setState({ data: null, error: null, loading: false });
      return;
    }
    const ctrl = new AbortController();
    setState({ data: null, error: null, loading: true });
    api
      .stationHistory(id, { signal: ctrl.signal })
      .then((data) => setState({ data, error: null, loading: false }))
      .catch((e: unknown) => {
        if (!ctrl.signal.aborted) setState({ data: null, error: e instanceof Error ? e.message : 'Erreur', loading: false });
      });
    return () => ctrl.abort();
  }, [id]);
  return state;
}
