# Consignes pour le développement assisté par IA

- Monorepo pnpm : `apps/web` (Next.js, export statique), `packages/core` (logique pure), `packages/api` (contrat et client),
  `services/ingest` (flux officiel), `services/api` (Worker Cloudflare et serveur de dev Node).
- **Une app Expo est prévue** (`apps/mobile`) : toute décision doit la rendre possible.
- `packages/core` n'importe jamais React, le DOM ni une API navigateur (`window`, `navigator`, `localStorage`…).
- Géolocalisation, stockage, haptique et carte passent par les adaptateurs (`packages/core/src/adapters.ts`, implémentation web dans `apps/web/src/adapters`).
- Composants d'UI fins ; la logique vit dans les hooks (`apps/web/src/hooks`), qui appellent `core`.
- Pas d'API routes Next.js pour la logique métier : tout passe par `services/api`.
- La position envoyée au serveur est arrondie (~100 m) et n'est jamais journalisée ni stockée.
- Textes d'interface en français. Le discours reste « à l'arrêt » ou « passager », jamais « au volant ».
- Avant de pousser : `pnpm typecheck && pnpm test && pnpm build`.
