# Déploiement

Cible : **Cloudflare** (compatible avec un usage commercial, contrairement au plan gratuit de Vercel).

## 1. API — Cloudflare Worker

Le plan **Workers Paid (5 $/mois)** est requis : parser le flux (~16 Mo de JSON) à chaque ingestion
dépasse la limite de 10 ms CPU du plan gratuit.

```bash
cd services/api
pnpm wrangler login
pnpm wrangler kv namespace create SNAPSHOTS
# Copier l'id renvoyé dans wrangler.toml ([[kv_namespaces]] id = "…")
```

Dans `wrangler.toml`, régler `ALLOWED_ORIGINS` sur l'origine du site (par exemple `https://jaugo.app`), puis :

```bash
pnpm deploy
```

Le cron `*/15 * * * *` alimente le KV. Au tout premier appel, si aucun snapshot n'existe encore, le Worker
répond 503 et lance une ingestion en arrière-plan ; les requêtes suivantes sont servies dès qu'elle est terminée
(~10 s). Le prochain cron prend ensuite le relais.

Contrôle : `curl https://<worker>/v1/health`.

Coûts KV : 2 écritures par ingestion, soit environ 5 800 par mois, largement dans le quota inclus.

## 2. Web — Cloudflare Pages

- Commande de build : `pnpm install --frozen-lockfile && pnpm build`
- Répertoire de sortie : `apps/web/out`
- Variable d'environnement : `NEXT_PUBLIC_API_URL=https://<worker ou api.jaugo.app>`
- Version de Node : 22

`apps/web/public/_headers` configure le cache (immuable pour `/_next/static`, pas de cache pour `sw.js`)
et les en-têtes de sécurité.

## 3. Domaine

Brancher `jaugo.app` (ou le domaine retenu) sur Pages, et par exemple `api.jaugo.app` sur le Worker
(Custom Domain). Mettre à jour `ALLOWED_ORIGINS` et `NEXT_PUBLIC_API_URL` en conséquence.

## Avant l'ouverture publique

- Vérifier la disponibilité du nom (domaine, stores, INPI classes 9 et 39).
- Ajouter une mesure d'audience anonyme et sans cookie, si souhaité (Plausible ou PostHog configuré en ce sens).
- Relire la page `/confidentialite` (adresse de contact).
