import type { NextConfig } from 'next';

const config: NextConfig = {
  // Export statique pour Cloudflare Pages : pas de logique métier côté Next (tout passe par l'API).
  output: 'export',
  trailingSlash: true,
  images: { unoptimized: true },
  transpilePackages: ['@jaugo/core', '@jaugo/api'],
  reactStrictMode: true,
};

export default config;
