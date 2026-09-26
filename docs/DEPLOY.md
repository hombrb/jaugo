# Guide de déploiement

Ce guide met Jaugo en ligne de bout en bout, **pour 0 €** : ingestion des prix, API et web app.
Comptez environ 30 minutes la première fois.

## Sommaire

1. [Vue d'ensemble](#1-vue-densemble)
2. [Prérequis](#2-prérequis)
3. [Stockage des données : bucket R2](#3-stockage-des-données--bucket-r2)
4. [Ingestion : GitHub Actions](#4-ingestion--github-actions)
5. [Site et API en un seul Worker (voie la plus simple)](#5-site-et-api-en-un-seul-worker-voie-la-plus-simple)
6. [API seule : Cloudflare Worker](#6-api-seule--cloudflare-worker)
7. [Web app seule : Cloudflare Pages](#7-web-app-seule--cloudflare-pages)
8. [Domaine personnalisé](#8-domaine-personnalisé)
9. [Vérifications finales](#9-vérifications-finales)
10. [Mises à jour et exploitation](#10-mises-à-jour-et-exploitation)
11. [Dépannage](#11-dépannage)
12. [Coûts et limites](#12-coûts-et-limites)
13. [Avant l'ouverture publique](#13-avant-louverture-publique)

---

## 1. Vue d'ensemble

Configuration en production : **un seul Worker `jaugo`** (fichier `wrangler.jsonc` à la racine), déployé par
Workers Builds à chaque push, qui sert à la fois le site statique et l'API sur la même origine (étape 5).

```
                 toutes les 30 min
GitHub Actions ─────────────────────▶ Cloudflare R2  (tuiles JSON, ~10 Mo)
 (services/ingest)   ingestion +            ▲
                     tuiles modifiées       │ lecture seule (binding DATA)
                                            │
Navigateur ──▶ Cloudflare Worker `jaugo` ───┘
               /            → site statique (apps/web/out, binding ASSETS)
               /v1/*        → API (services/api/src/worker.ts)
```

| Brique | Rôle | Où | Code |
| --- | --- | --- | --- |
| Ingestion | Télécharge le flux officiel (API Opendatasoft, ou flux XML roulez-eco en secours), découpe les stations en tuiles de 0,25° et n'écrit dans R2 que les tuiles modifiées | GitHub Actions | `services/ingest`, `.github/workflows/ingest.yml` |
| Stockage | Tuiles, index et manifeste | Cloudflare R2, bucket `jaugo-data` | — |
| Site + API | Sert l'export statique et `/v1/*` ; l'API ne lit que les tuiles couvrant le rayon demandé et les garde en cache mémoire | Cloudflare Worker `jaugo` (Workers Builds) | `wrangler.jsonc`, `services/api`, `apps/web` |

Les étapes 6 à 8 décrivent l'autre montage, toujours possible : API seule sur un Worker `jaugo-api`
(`services/api/wrangler.toml`) et site sur Cloudflare Pages.

La position de l'utilisateur est arrondie à ~100 m par le client et par le serveur, et n'est jamais stockée.

---

## 2. Prérequis

**Comptes**

- Un compte **Cloudflare** (plan gratuit). R2 demande d'enregistrer un moyen de paiement même en restant
  dans l'offre gratuite.
- Le dépôt **GitHub** `jaugo`, avec les droits d'administration (pour créer les secrets).

**En local**

- Node 22 et pnpm 10 (`corepack enable` suffit : la version est fixée dans `package.json`).
- Le dépôt cloné, avec les dépendances installées :

```bash
git clone https://github.com/<vous>/jaugo.git
cd jaugo
pnpm install
```

- Connexion à Cloudflare depuis le terminal (ouvre le navigateur) :

```bash
pnpm --filter @jaugo/api-service exec wrangler login
```

> Astuce : pour la suite, `cd services/api` puis `pnpm exec wrangler …` évite de répéter le filtre.

---

## 3. Stockage des données : bucket R2

### 3.1 Créer le bucket

```bash
cd services/api
pnpm exec wrangler r2 bucket create jaugo-data
```

Le nom `jaugo-data` est celui attendu par `services/api/wrangler.toml`. Si vous en choisissez un autre,
modifiez `bucket_name` dans ce fichier et le secret `R2_BUCKET` (étape 4).

### 3.2 Créer un token d'accès pour l'ingestion

Dans le tableau de bord Cloudflare :

1. **R2 Object Storage** → **Manage API tokens** → **Create API token**.
2. Permissions : **Object Read & Write**.
3. Portée : **Apply to specific buckets only** → `jaugo-data`.
4. Validez, puis notez les trois valeurs affichées **une seule fois** :
   - **Access Key ID** ;
   - **Secret Access Key** ;
   - l'**Account ID**, visible aussi dans la barre latérale de la page R2 et dans l'URL du tableau de bord.

Ce token ne sert qu'à GitHub Actions. Le Worker, lui, accède au bucket par un *binding* : il n'a besoin d'aucune clé.

---

## 4. Ingestion : GitHub Actions

### 4.1 Ajouter les secrets

Dans le dépôt GitHub : **Settings → Secrets and variables → Actions → New repository secret**.

| Secret | Valeur |
| --- | --- |
| `R2_ACCOUNT_ID` | Account ID Cloudflare |
| `R2_ACCESS_KEY_ID` | Access Key ID du token R2 |
| `R2_SECRET_ACCESS_KEY` | Secret Access Key du token R2 |
| `R2_BUCKET` | `jaugo-data` |

### 4.2 Lancer la première ingestion

Le workflow `.github/workflows/ingest.yml` doit être présent sur la **branche par défaut** : GitHub n'exécute les
crons que depuis celle-ci.

1. **Actions** → **Ingestion des prix** → **Run workflow**.
2. Le run dure environ 1 minute. Le journal de l'étape `publish:tiles` doit se terminer par une ligne du type :

```
opendatasoft: 9800 stations (3 invalides, 68 prix aberrants)
publication : 2164 fichiers écrits, 0 inchangés
9800 stations, 1089 tuiles
```

Les runs suivants n'écrivent que les tuiles modifiées : environ 80 fichiers.

### 4.3 Vérifier le contenu du bucket

```bash
cd services/api
pnpm exec wrangler r2 object get jaugo-data/v1/manifest.json --remote --pipe | head -c 300
```

### 4.4 Fréquence

Le cron est réglé sur `7,37 * * * *`, soit toutes les 30 minutes :

- **dépôt privé** : c'est le maximum pour rester dans les 2 000 minutes gratuites par mois ;
- **dépôt public** : les minutes sont illimitées, vous pouvez passer à `*/15 * * * *` dans `ingest.yml`.

Pour tester l'ingestion en local avec les mêmes identifiants :

```bash
R2_ACCOUNT_ID=… R2_ACCESS_KEY_ID=… R2_SECRET_ACCESS_KEY=… R2_BUCKET=jaugo-data \
  pnpm --filter @jaugo/ingest publish:tiles
```

---

## 5. Site et API en un seul Worker (voie la plus simple)

Le fichier `wrangler.jsonc` à la racine du dépôt déploie **un seul Worker `jaugo`**. Il sert à la fois la web app
statique (`apps/web/out`) et l'API `/v1/*`, sur la même origine : pas de CORS, pas de `NEXT_PUBLIC_API_URL` à régler.
Cette voie remplace les étapes 6 à 8. Gardez-les si vous préférez séparer le site (Pages) et l'API (Worker `jaugo-api`).

### 5.1 Connecter le dépôt

Tableau de bord Cloudflare : **Workers & Pages → Create → Workers → Import a repository** → le dépôt `jaugo`.

| Réglage | Valeur |
| --- | --- |
| Project name | `jaugo`, identique au champ `name` de `wrangler.jsonc` |
| Root directory | *(vide, racine du dépôt)* |
| Build command | *(vide possible : `wrangler.jsonc` lance `pnpm run build` via `build.command`)* |
| Deploy command | `npx wrangler deploy` |
| Variable de build | `NODE_VERSION` = `22` |

Si vous donnez un autre nom au projet, changez `name` dans `wrangler.jsonc` : Workers Builds refuse de déployer
quand les deux noms diffèrent.

Le bucket `jaugo-data` doit exister avant le premier déploiement (étape 3.1), sinon le binding R2 échoue.

### 5.2 Vérifier

Chaque push sur la branche de production redéploie le Worker. Une fois le déploiement terminé :

```bash
SITE=https://jaugo.<sous-domaine>.workers.dev
curl -s "$SITE/v1/health"       # {"ok":true,"stations":…}
curl -sI "$SITE/" | head -1     # HTTP/2 200
```

Pour un domaine personnalisé : Worker `jaugo` → **Settings → Domains & Routes → Add → Custom domain**.

### 5.3 Erreur « application detection logic has been run in the root of a workspace »

Wrangler ne trouve pas de configuration à la racine. C'est le cas sur une version du dépôt antérieure à l'ajout de
`wrangler.jsonc` : vérifiez que la branche déployée le contient. Pour déployer l'API seule à la place, réglez
**Root directory** sur `services/api` et **Deploy command** sur `pnpm exec wrangler deploy --config wrangler.toml` (sans `--config`, Wrangler remonte au `wrangler.jsonc` racine).

### 5.4 Erreur « The directory specified by the "assets.directory" field … does not exist »

`apps/web/out` n'a pas été généré avant le déploiement. Le champ `build.command` de `wrangler.jsonc` lance le
build du site avant chaque `wrangler deploy` / `wrangler versions upload` : vérifiez que la branche déployée le contient.

### 5.5 Erreur « Your Wrangler configuration is missing a `previews` block »

Les branches autres que la production sont déployées en *Preview* par `npx wrangler preview`, qui exige un bloc
`previews` dans `wrangler.jsonc`. Il est présent : les previews lisent le bucket `jaugo-data` (le Worker n'y écrit jamais).

---

## 6. API seule : Cloudflare Worker

### 6.1 Configurer

Dans `services/api/wrangler.toml`, `ALLOWED_ORIGINS` liste les origines autorisées à appeler l'API (CORS).
Gardez `"*"` pour le premier déploiement, puis restreignez-la à l’étape 8 :

```toml
[vars]
ALLOWED_ORIGINS = "https://jaugo.app,https://jaugo.pages.dev"
```

### 6.2 Déployer

```bash
cd services/api
pnpm run deploy:worker
```

> Utilisez bien `pnpm run deploy:worker` : `pnpm deploy`, sans `run`, est une commande interne de pnpm
> sans rapport avec le Worker.

Wrangler affiche l'URL publique, par exemple `https://jaugo-api.<sous-domaine>.workers.dev`.

### 6.3 Tester

```bash
API=https://jaugo-api.<sous-domaine>.workers.dev
curl -s "$API/v1/health"
curl -s "$API/v1/search?lat=48.857&lon=2.352&fuel=gazole&radius=10" | head -c 400
```

`/v1/health` doit répondre `{"ok":true,"stations":9800,…}`. Une réponse `503` signifie que le bucket est
encore vide : relancez l'étape 4.2.

---

## 7. Web app seule : Cloudflare Pages

L'URL de l'API est **intégrée au moment du build** (`NEXT_PUBLIC_API_URL`). Si elle change, il faut rebuilder.

### Option A : connexion Git (recommandée)

Dans le tableau de bord : **Workers & Pages → Create → Pages → Connect to Git**, choisissez le dépôt, puis :

| Réglage | Valeur |
| --- | --- |
| Production branch | `main` |
| Framework preset | None |
| Build command | `pnpm build` |
| Build output directory | `apps/web/out` |
| Root directory | *(vide, racine du dépôt)* |

Variables d'environnement, en production **et** en preview :

| Variable | Valeur |
| --- | --- |
| `NEXT_PUBLIC_API_URL` | `https://jaugo-api.<sous-domaine>.workers.dev` |
| `NODE_VERSION` | `22` |

Pages détecte `pnpm-lock.yaml` et installe les dépendances. Si l'installation échoue sur une version de pnpm,
remplacez la commande de build par :

```
npx pnpm@10.33.0 install --frozen-lockfile && npx pnpm@10.33.0 build
```

Chaque push sur `main` redéploie le site, et chaque PR obtient une URL de preview.

### Option B : envoi direct depuis votre machine

```bash
NEXT_PUBLIC_API_URL=https://jaugo-api.<sous-domaine>.workers.dev pnpm build
cd services/api
pnpm exec wrangler pages deploy ../../apps/web/out --project-name jaugo
```

Au premier envoi, Wrangler propose de créer le projet `jaugo`. Le site est ensuite servi sur `https://jaugo.pages.dev`.

### Ce qui est déjà configuré

- `apps/web/public/_headers` : cache immuable pour `/_next/static/*`, pas de cache pour `sw.js`, en-têtes de
  sécurité, et `Permissions-Policy` limitée à la géolocalisation.
- `trailingSlash: true` : `/confidentialite/` est servi comme un fichier statique, sans règle de réécriture.
- Service worker et manifeste PWA : l'app est installable depuis Safari (« Sur l'écran d'accueil ») ou Chrome.

---

## 8. Domaine personnalisé

1. Ajoutez le domaine (par exemple `jaugo.app`) à Cloudflare : **Websites → Add a site**, puis changez les
   serveurs DNS chez le registrar.
2. **Web** : projet Pages → **Custom domains** → `jaugo.app` (et `www.jaugo.app` si besoin).
3. **API** : Worker `jaugo-api` → **Settings → Domains & Routes → Add → Custom domain** → `api.jaugo.app`.
4. Mettez à jour la configuration :
   - `ALLOWED_ORIGINS = "https://jaugo.app"` dans `wrangler.toml`, puis `pnpm run deploy:worker` ;
   - `NEXT_PUBLIC_API_URL=https://api.jaugo.app` dans Pages, puis **Retry deployment** (ou un nouveau push).

La géolocalisation du navigateur exige HTTPS : c'est le cas sur `*.pages.dev` et sur un domaine servi par
Cloudflare.

---

## 9. Vérifications finales

- [ ] `curl https://jaugo.<sous-domaine>.workers.dev/v1/health` (ou votre domaine) renvoie `"ok":true` et une date `sourceUpdatedAt` de moins d'une heure.
- [ ] Le site s'ouvre, demande la localisation et affiche le « Meilleur choix » en moins de 2 secondes.
- [ ] Les filtres (carburant, rayon, mode) relancent la recherche.
- [ ] La fiche d'une station affiche tous les prix, les horaires et les services.
- [ ] « Y aller » ouvre Waze, Google Maps ou Plans.
- [ ] Hors ligne (mode avion après un premier chargement), l'app affiche les derniers résultats avec « Hors ligne ».
- [ ] Le bas de la liste affiche la mention « Source : ministère de l'Économie – prix-carburants.gouv.fr » et la date.
- [ ] La page `/confidentialite/` est accessible.
- [ ] Dans la console du navigateur, aucune erreur CORS.

---

## 10. Mises à jour et exploitation

| Action | Commande ou geste |
| --- | --- |
| Déployer site + API (Worker `jaugo`) | Push ou merge sur `main` : Workers Builds redéploie. Chaque autre branche obtient une *Preview* |
| Montage séparé (étapes 6-7) | API : `cd services/api && pnpm run deploy:worker` ; site : push (Pages) ou `wrangler pages deploy` |
| Forcer une ingestion | **Actions → Ingestion des prix → Run workflow** |
| Suivre les erreurs de l'API | Worker → **Logs** (observabilité activée dans `wrangler.jsonc`), ou `pnpm exec wrangler tail` |
| Voir l'état des données | `GET /v1/health` : `generatedAt` donne la date d'ingestion, `sourceUpdatedAt` le dernier prix publié |
| Revenir à une version précédente de l'API | Worker → **Deployments** → **Rollback** |
| Revenir à une version précédente (Worker `jaugo`) | Worker `jaugo` → **Deployments** → **Rollback** (site et API reviennent ensemble) |

Le format des tuiles est versionné par le préfixe `v1/`. Pour un changement de format incompatible, publiez
sous `v2/` et déployez le Worker correspondant : l'ancienne version continue de fonctionner pendant la transition.

---

## 11. Dépannage

| Symptôme | Cause probable | Correction |
| --- | --- | --- |
| Workers Builds : « application detection logic has been run in the root of a workspace » | La branche déployée n'a pas de `wrangler.jsonc` à la racine | Déployer une branche qui le contient (voir 5.3) |
| `/v1/health` répond `503` | Aucun manifeste dans R2 | Lancer le workflow d'ingestion (4.2) et vérifier le nom du bucket |
| Le workflow échoue avec `R2 PUT … HTTP 403` | Token sans écriture, ou limité à un autre bucket | Recréer le token en *Object Read & Write* sur `jaugo-data` |
| Le workflow échoue avec `Variables manquantes` | Secret absent ou mal nommé | Vérifier les quatre secrets `R2_*` (4.1) |
| Le workflow échoue sur `Ingestion impossible` | Les deux sources officielles sont indisponibles | Rien à faire : le run suivant réessaie, et l'API continue de servir les dernières tuiles |
| Le site affiche « Serveur injoignable » | `NEXT_PUBLIC_API_URL` absente ou erronée au moment du build | Corriger la variable dans Pages puis rebuilder |
| Erreur CORS dans la console | L'origine du site n'est pas dans `ALLOWED_ORIGINS` | Ajouter l'origine exacte (schéma + domaine, sans `/` final) puis redéployer le Worker |
| Les prix ne se mettent plus à jour | Cron désactivé (dépôt public inactif depuis 60 jours) ou workflow absent de `main` | **Actions → Ingestion des prix → Enable workflow**, puis un run manuel |
| « Localisation nécessaire » en permanence | Permission refusée, ou site servi en HTTP | Autoriser la localisation dans les réglages du navigateur ; servir en HTTPS |
| La carte reste grise | Tuiles OpenFreeMap bloquées (bloqueur de contenu, réseau d'entreprise) | Autoriser `tiles.openfreemap.org` |
| Erreur `1102` (CPU dépassé) sur le Worker | Zone très dense et rayon de 50 km sur un isolate froid | Rare : la requête suivante est servie depuis le cache. Si cela se répète, passer à des tuiles de 0,2° |

---

## 12. Coûts et limites

Ordres de grandeur à revérifier sur les pages tarifs de Cloudflare et GitHub :

| Service | Offre gratuite | Usage estimé de Jaugo |
| --- | --- | --- |
| Workers | 100 000 requêtes/jour, 10 ms CPU par requête | < 2 ms CPU pour 10 km en ville, ~6 ms dans le pire cas |
| R2 : écritures (classe A) | 1 M/mois | ~120 000/mois |
| R2 : lectures (classe B) | 10 M/mois | 3 à 40 par isolate froid, puis cache mémoire |
| R2 : stockage | 10 Go | ~7 Mo |
| R2 : sortie de données | gratuite | — |
| Pages | 500 builds/mois, bande passante illimitée | 1 build par push |
| GitHub Actions, dépôt privé | 2 000 min/mois | ~1 440 min/mois (toutes les 30 min) |
| GitHub Actions, dépôt public | illimité | — |

Seul coût à prévoir : le nom de domaine.

---

## 13. Avant l'ouverture publique

- [ ] Vérifier la disponibilité du nom : domaine, stores et marque à l'INPI (classes 9 et 39).
- [ ] Restreindre `ALLOWED_ORIGINS` au domaine final.
- [ ] Compléter l'adresse de contact dans `apps/web/src/app/confidentialite/page.tsx`.
- [ ] Si souhaité, ajouter une mesure d'audience anonyme et sans cookie (Plausible, ou PostHog configuré
  sans identifiant persistant), puis mettre à jour la page de confidentialité.
- [ ] Tester sur un vrai téléphone, en extérieur : lisibilité au soleil, cap GPS en roulant (en passager).
