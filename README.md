# Jaugo

> **Ouvre, regarde, roule.** Jaugo montre en 3 secondes la meilleure station **devant soi**, pas autour de soi.

Jaugo est d'abord une web app installable (PWA) en Next.js. **Une version native React Native (Expo) est prévue** :
toute décision d'architecture doit la rendre possible sans réécriture (voir [Règles d'architecture](#règles-darchitecture)).

## Ce que fait le MVP

- Géolocalisation à l'ouverture, résultat affiché sans action.
- **Mode « devant moi »** : cône de ±45° autour du cap (élargi à ±90° s'il y a moins de 3 stations ; stations à moins de 1 km toujours incluses). Le cap vient du GPS au-dessus de 15 km/h, lissé sur 5 positions ; à l'arrêt, le dernier cap fiable reste valable 5 minutes ; sinon, recherche en cercle.
- **Score « vraie économie »** : `gain = V × (P_réf − P) − d_détour × C/100 × P`, avec V = 50 L, C = 6,5 L/100 km, P_réf = médiane des stations du cône, détour = vol d'oiseau × 1,3 (écart latéral au trajet si la station est devant).
- **Autoroute** (≥ 90 km/h avec cap) : aires sur le trajet sans détour ; stations hors autoroute signalées si elles sont à moins de 3 km latéralement (en attendant les sorties réelles en V2), avec une pénalité de sortie.
- Interface sobre : pilule de contexte et filtres en chips, palette monochrome, carte avec pins de prix noirs (le meilleur choix en pin blanc cerclé, étiquettes sans chevauchement), feuille tirable avec le « Meilleur choix » puis la liste triée (économie, prix, distance).
- La couleur ne sert qu'aux indicateurs : un point de fraîcheur du prix (vert ≤ 6 h, jaune ≤ 24 h, orange ≤ 72 h, gris au-delà) et l'écart au prix moyen en centimes (vert en dessous, rouge au-dessus). Au-delà de 7 jours, un prix est exclu du score ; une station en rupture est exclue de la recommandation.
- Fiche station : tous les prix, horaires, services, automate 24/24, ruptures.
- « Y aller » : deep links Waze, Google Maps et Plans (le choix est mémorisé).
- Carburant (Gazole, SP95-E10, SP98, E85, GPLc), rayon (5, 10, 20 ou 50 km) et mode mémorisés sur l'appareil, sans compte.
- Hors ligne : derniers résultats affichés avec leur âge ; la coquille de l'app est mise en cache par le service worker.
- Mode sombre automatique, zones tactiles d'au moins 60 px pour les actions principales.
- Mention obligatoire de la source et de la date de mise à jour, et page `/confidentialite`.

## Structure

```
jaugo/
  apps/web          Next.js (App Router, export statique), Tailwind, MapLibre, Motion
  apps/mobile       Expo, à créer plus tard
  packages/core     Logique pure en TypeScript : géo, cap, cône, score, qualité, formats, types
  packages/api      Contrat HTTP et client de l'API, partagés entre web et mobile
  services/ingest   Ingestion du flux officiel (API Opendatasoft, XML roulez-eco en secours) et publication des tuiles
  services/api      API en lecture seule : Cloudflare Worker (lit les tuiles dans R2) et serveur Node de dev
```

## Démarrer en local

Prérequis : Node 22 et pnpm 10.

```bash
pnpm install
pnpm dev          # API sur :8787 (ingère le flux au démarrage) + web sur :3000
```

Ou séparément : `pnpm dev:api` puis `pnpm dev:web`. L'URL de l'API se règle avec `NEXT_PUBLIC_API_URL`
(voir `apps/web/.env.example`). Le serveur de dev ingère le flux et publie les tuiles dans `.data/r2`
(un « R2 » local), puis sert l'API avec le même code que le Worker. `OFFLINE=1 pnpm dev:api` réutilise ces tuiles sans réseau.

```bash
pnpm test         # Vitest (core, ingest, api)
pnpm typecheck    # tous les paquets
pnpm build        # export statique de la web app dans apps/web/out
pnpm --filter @jaugo/ingest publish:tiles --fs ../../.data/r2   # ingestion + tuiles en local
pnpm --filter @jaugo/ingest snapshot   # snapshot complet dans .data/snapshot.json
```

## API

| Route | Description |
| --- | --- |
| `GET /v1/search?lat&lon&fuel&radius&heading&mode&speed` | Stations classées + recommandation. `mode` = `ahead` (défaut) ou `around`. |
| `GET /v1/stations/:id` | Fiche complète d'une station |
| `GET /v1/stations/:id/history` | Historique des prix (un relevé par jour, 365 derniers jours) |
| `GET /v1/places?q=` | Villes ayant une station (nom ou code postal), pour qui ne partage pas sa position |
| `GET /v1/health` | État du snapshot |

La position est arrondie à ~100 m par le client **et** par le serveur, puis n'est jamais journalisée ni stockée.

## Données

Source : flux officiel « Prix des carburants en France – flux instantané v2 » (ministère de l'Économie –
prix-carburants.gouv.fr), sous Licence ouverte. L'ingestion tourne toutes les 30 minutes dans GitHub Actions.
Elle convertit les dates (heure de Paris) en UTC, écarte les coordonnées invalides et les prix aberrants
(au-delà de ±30 % de la médiane départementale). Elle découpe ensuite les ~9 800 stations en tuiles de 0,25°
au format compact (`packages/core/src/tile-codec.ts`) et n'écrit dans Cloudflare R2 que les tuiles modifiées.
Le Worker ne lit que les tuiles couvrant le rayon demandé et les garde en cache : cela tient dans les 10 ms CPU
du plan gratuit. **Coût d'hébergement : 0 €.**

Historique : au premier passage après midi (heure de Paris), l'ingestion relève le prix du jour de chaque station
dans `v1/history/{année}/{tuile}.json` (`packages/core/src/history.ts`). Seuls les changements de prix sont gardés,
soit quelques dizaines de Mo par an.

Pas encore fait : enrichissement des enseignes via OpenStreetMap (le champ `brand` est prévu), import de l'historique antérieur (archives annuelles du flux officiel).

## Règles d'architecture

À respecter aussi pour le développement assisté par IA (voir `CLAUDE.md`) :

1. `packages/core` n'importe **jamais** React, le DOM ou une API du navigateur. C'est ce qui garantit sa réutilisation sur mobile.
2. La géolocalisation, le stockage local, l'haptique et la carte passent par des **adaptateurs** : les interfaces sont dans `packages/core/src/adapters.ts`, l'implémentation web dans `apps/web/src/adapters` (et plus tard dans `apps/mobile`). La carte affiche un `MapModel` calculé par core.
3. Les composants d'UI restent **fins** : ils affichent, la logique vit dans des hooks qui appellent `core`.
4. **Pas d'API routes Next.js** pour la logique métier : tout passe par l'API séparée (`services/api`), que l'app Expo appellera telle quelle.

## Déploiement

En production, un seul Worker Cloudflare `jaugo` (`wrangler.jsonc` à la racine) sert le site statique et l'API `/v1/*`
sur la même origine. Workers Builds le redéploie à chaque merge sur `main` et crée une *Preview* par branche.
L'ingestion tourne dans GitHub Actions et publie les tuiles dans R2 (bucket `jaugo-data`).
Détails, montage séparé (Pages + Worker API) et dépannage : [docs/DEPLOY.md](docs/DEPLOY.md).

## Sécurité routière

Jaugo s'utilise à l'arrêt ou par un passager, jamais « au volant ».
