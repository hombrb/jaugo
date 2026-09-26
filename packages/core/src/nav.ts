import type { LatLon } from './geo';

export type NavApp = 'waze' | 'google' | 'apple';

export const NAV_APP_LABELS: Record<NavApp, string> = {
  waze: 'Waze',
  google: 'Google Maps',
  apple: 'Plans',
};

/** Deep links universels (ouvrent l'app si installée, sinon le web). */
export function navigationUrl(app: NavApp, to: LatLon): string {
  const ll = `${to.lat.toFixed(6)},${to.lon.toFixed(6)}`;
  switch (app) {
    case 'waze':
      return `https://waze.com/ul?ll=${ll}&navigate=yes`;
    case 'google':
      return `https://www.google.com/maps/dir/?api=1&destination=${ll}&travelmode=driving`;
    case 'apple':
      return `https://maps.apple.com/?daddr=${ll}&dirflg=d`;
  }
}
