'use client';
import { HeadingTracker, type GeolocationErrorCode, type HeadingState, type LatLon } from '@jaugo/core';
import { useEffect, useRef, useState } from 'react';
import { geolocation } from '@/adapters';

export interface LocationState {
  position: (LatLon & { accuracy: number | null }) | null;
  heading: HeadingState;
  error: GeolocationErrorCode | null;
}

const NO_HEADING: HeadingState = { heading: null, source: 'none', speedKmh: 0, ageMs: 0 };

/** Position et cap de déplacement, via l'adaptateur de géolocalisation et le HeadingTracker de core. */
export function useLocation(enabled = true): LocationState {
  const tracker = useRef(new HeadingTracker());
  const [state, setState] = useState<LocationState>({ position: null, heading: NO_HEADING, error: null });

  useEffect(() => {
    if (!enabled) return;
    const stop = geolocation.watch(
      (fix) => {
        const heading = tracker.current.push(fix);
        setState({ position: { lat: fix.lat, lon: fix.lon, accuracy: fix.accuracy ?? null }, heading, error: null });
      },
      (error) => setState((s) => ({ ...s, error: s.position ? null : error })),
    );
    // À l'arrêt, le navigateur n'émet plus de positions : on fait expirer le dernier cap.
    const tick = setInterval(() => {
      setState((s) => {
        if (!s.position) return s;
        const heading = tracker.current.current(Date.now());
        return heading.source === s.heading.source && heading.heading === s.heading.heading ? s : { ...s, heading };
      });
    }, 15_000);
    return () => {
      stop();
      clearInterval(tick);
    };
  }, [enabled]);

  return state;
}
