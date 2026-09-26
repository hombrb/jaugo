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
- Tests : Vitest sur `packages/*` et `services/*` uniquement (`vitest.config.ts`). `apps/web` n'a pas de tests :
  mettre la logique testable dans `core`.

## Déploiement

- Production : **un seul Worker `jaugo`** défini par `wrangler.jsonc` à la racine. Il sert `apps/web/out` (binding `ASSETS`)
  et l'API `/v1/*` (`services/api/src/worker.ts`, binding R2 `DATA` → bucket `jaugo-data`). En production, le web appelle
  l'API sur la même origine (`NEXT_PUBLIC_API_URL` vide, voir `apps/web/src/lib/api.ts`).
- Workers Builds (connecté à GitHub) déploie `main` avec `npx wrangler deploy` et chaque autre branche avec
  `npx wrangler preview`, qui exige le bloc `previews` de `wrangler.jsonc`. URL de preview :
  `https://<branche>-jaugo.<sous-domaine>.workers.dev`.
- `wrangler.jsonc` lance lui-même le build du site (`build.command` : `pnpm -w run build`) : ne pas retirer, sinon
  `assets.directory` n'existe pas au moment du déploiement.
- `services/api/wrangler.toml` (Worker `jaugo-api`, API seule) : toujours passer `--config wrangler.toml`. Sans lui,
  Wrangler remonte au `wrangler.jsonc` racine, même lancé depuis `services/api`.
- Wrangler est épinglé en devDependency racine : utiliser `pnpm exec wrangler`, pas une version globale.
- Ingestion : `.github/workflows/ingest.yml` (cron 30 min), secrets `R2_*` du dépôt. Le Worker ne fait que lire R2.
- Guide complet et dépannage : `docs/DEPLOY.md`.

## Pièges connus

- **Workers : ne jamais partager une promesse d'I/O en cours entre requêtes** (cache de promesse au niveau module).
  Si la requête qui l'a lancée est annulée par le client, l'I/O est abandonnée, la promesse ne se résout jamais et
  toutes les requêtes qui l'attendent restent bloquées. Mettre en cache les valeurs résolues, pas les promesses.
- **Géolocalisation mobile** : juste après l'autorisation, le téléphone envoie une rafale de positions à quelques
  dizaines de ms d'intervalle. `useSearch` annule alors la requête en cours à chaque position : une requête annulée
  ne doit pas compter comme faite. Ne pas déduire de vitesse de positions trop rapprochées ou plus proches que leur
  imprécision (`HeadingTracker`, `packages/core/src/heading.ts`) ; l'API refuse une vitesse > 400 km/h.
- iOS Safari : `coords.heading` et `coords.speed` valent souvent `null`/`NaN` (toujours tester `Number.isFinite`),
  pas de `navigator.vibrate`, et une autorisation refusée n'est plus redemandée (recharger ne suffit pas).
- `pnpm deploy` est une commande interne de pnpm : les scripts de déploiement s'appellent `deploy:worker`.
