'use client';
import type { StationResponse } from '@jaugo/api';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';

export function useStation(id: string | null) {
  const [state, setState] = useState<{ data: StationResponse | null; error: string | null; loading: boolean }>({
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
      .station(id, { signal: ctrl.signal })
      .then((data) => setState({ data, error: null, loading: false }))
      .catch((e: unknown) => {
        if (!ctrl.signal.aborted) setState({ data: null, error: e instanceof Error ? e.message : 'Erreur', loading: false });
      });
    return () => ctrl.abort();
  }, [id]);
  return state;
}
