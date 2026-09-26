# Déploiement (coût : 0 €)

Tout tient dans les offres gratuites de Cloudflare et GitHub :

```
GitHub Actions (cron 30 min) ──ingest + tuiles──▶ Cloudflare R2 ◀──lecture── Worker (API) ◀── Web (Pages)
```

- **Ingestion** : GitHub Actions exécute `services/ingest` sous Node (pas de limite CPU), découpe les stations en tuiles
  de 0,25° au format compact, et n'écrit dans R2 que les tuiles modifiées (environ 80 par run).
- **API** : le Worker ne fait que lire. Une recherche ne parse que les tuiles qui couvrent le rayon, et les tuiles
  restent en cache mémoire. Temps CPU mesuré : moins de 2 ms pour 10 km en ville ; environ 6 ms dans le pire cas
  (Paris, 50 km, isolate froid). La limite du plan gratuit est de 10 ms.

Les ordres de grandeur ci-dessous sont à revérifier sur les pages tarifs de Cloudflare et GitHub :

| Service | Offre gratuite | Usage estimé |
| --- | --- | --- |
| Workers | 100 000 requêtes/jour, 10 ms CPU | < 2 ms en usage courant |
| R2 : écritures (classe A) | 1 M/mois | ~120 000/mois |
| R2 : lectures (classe B) | 10 M/mois | 3 à 40 par isolate froid, puis cache |
| R2 : stockage | 10 Go | ~7 Mo |
| GitHub Actions, dépôt privé | 2 000 min/mois | ~1 440 min/mois (toutes les 30 min) |
| GitHub Actions, dépôt public | illimité | on peut passer à `*/15` |

## 1. Bucket R2

```bash
cd services/api
pnpm wrangler login
pnpm wrangler r2 bucket create jaugo-data
```

Dans le tableau de bord Cloudflare, ouvrir **R2 → Manage R2 API Tokens → Create API token** avec la permission
*Object Read & Write* limitée au bucket `jaugo-data`. Noter l'Access Key ID, la Secret Access Key et l'Account ID.

## 2. Ingestion — GitHub Actions

Dans le dépôt GitHub, sous **Settings → Secrets and variables → Actions**, créer :

- `R2_ACCOUNT_ID`
- `R2_ACCESS_KEY_ID`
- `R2_SECRET_ACCESS_KEY`
- `R2_BUCKET` = `jaugo-data`

Lancer une première fois **Actions → Ingestion des prix → Run workflow**. Le cron prend ensuite le relais toutes les
30 minutes. Deux points d'attention :

- GitHub peut retarder les crons de quelques minutes.
- Sur un dépôt public, les crons sont désactivés après 60 jours sans activité sur le dépôt.

En local, pour tester avec les mêmes secrets : `R2_…=… pnpm --filter @jaugo/ingest publish:tiles`.

## 3. API — Cloudflare Worker (plan gratuit)

Régler `ALLOWED_ORIGINS` dans `services/api/wrangler.toml` (par exemple `https://jaugo.app`), puis :

```bash
cd services/api
pnpm deploy
curl https://<worker>/v1/health
```

## 4. Web — Cloudflare Pages

- Commande de build : `pnpm install --frozen-lockfile && pnpm build`
- Répertoire de sortie : `apps/web/out`
- Variable d'environnement : `NEXT_PUBLIC_API_URL=https://<worker ou api.jaugo.app>`
- Version de Node : 22

`apps/web/public/_headers` configure le cache (immuable pour `/_next/static`, pas de cache pour `sw.js`)
et les en-têtes de sécurité.

## 5. Domaine

Brancher `jaugo.app` (ou le domaine retenu) sur Pages, et par exemple `api.jaugo.app` sur le Worker
(Custom Domain). Mettre à jour `ALLOWED_ORIGINS` et `NEXT_PUBLIC_API_URL` en conséquence.

## Avant l'ouverture publique

- Vérifier la disponibilité du nom (domaine, stores, INPI classes 9 et 39).
- Ajouter une mesure d'audience anonyme et sans cookie, si souhaité (Plausible ou PostHog configuré en ce sens).
- Relire la page `/confidentialite` (adresse de contact).
