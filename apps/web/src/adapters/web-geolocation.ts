import type { GeolocationAdapter } from '@jaugo/core';

/** Implémentation web de l'adaptateur de géolocalisation (navigator.geolocation). */
export const webGeolocation: GeolocationAdapter = {
  watch(onFix, onError) {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      onError('unsupported');
      return () => {};
    }
    const id = navigator.geolocation.watchPosition(
      (pos) =>
        onFix({
          lat: pos.coords.latitude,
          lon: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          heading: pos.coords.heading,
          speed: pos.coords.speed,
          timestamp: pos.timestamp || Date.now(),
        }),
      (err) => onError(err.code === err.PERMISSION_DENIED ? 'denied' : err.code === err.TIMEOUT ? 'timeout' : 'unavailable'),
      { enableHighAccuracy: true, maximumAge: 5_000, timeout: 20_000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  },
};
