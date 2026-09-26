import type { Metadata, Viewport } from 'next';
import '@fontsource-variable/dm-sans';
import 'maplibre-gl/dist/maplibre-gl.css';
import './globals.css';
import { ServiceWorker } from '@/components/ServiceWorker';

export const metadata: Metadata = {
  title: 'Jaugo — la meilleure station devant vous',
  description:
    'Ouvre, regarde, roule. Jaugo montre en 3 secondes la station la moins chère dans votre direction, détour compris.',
  applicationName: 'Jaugo',
  manifest: '/manifest.webmanifest',
  appleWebApp: { capable: true, title: 'Jaugo', statusBarStyle: 'black-translucent' },
  icons: { icon: '/icons/icon.svg', apple: '/icons/apple-touch-icon.png' },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#ffffff' },
    { media: '(prefers-color-scheme: dark)', color: '#000000' },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body>
        {children}
        <ServiceWorker />
      </body>
    </html>
  );
}
