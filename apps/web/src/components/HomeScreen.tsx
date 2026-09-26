'use client';
import {
  ageHoursSince,
  buildMapModel,
  cardinalFr,
  formatAge,
  FUEL_LABELS,
  navigationUrl,
  RADII_KM,
  SELECTABLE_FUELS,
  sortStations,
  type LatLon,
  type NavApp,
  type SortKey,
} from '@jaugo/core';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { haptics } from '@/adapters';
import { useLocation } from '@/hooks/useLocation';
import { useNow } from '@/hooks/useNow';
import { usePreferences } from '@/hooks/usePreferences';
import { useSearch } from '@/hooks/useSearch';
import { useStation } from '@/hooks/useStation';
import { useStationHistory } from '@/hooks/useStationHistory';
import { Attribution } from './Attribution';
import { FilterSheet } from './FilterSheet';
import { HeroCard } from './HeroCard';
import { MapView } from './MapView';
import { NavPicker } from './NavPicker';
import { PlaceSheet } from './PlaceSheet';
import { Sheet, type SheetSnap } from './Sheet';
import { StationDetail } from './StationDetail';
import { StationRow } from './StationRow';
import { TopBar, type FilterKey } from './TopBar';

const SORT_LABELS: Record<SortKey, string> = { score: 'économie', price: 'prix', distance: 'distance' };

/**
 * Écran principal. Composant d'orchestration : la logique vit dans les hooks et dans @jaugo/core.
 */
export function HomeScreen() {
  const { prefs, update, ready } = usePreferences();
  const place = prefs.place;
  // Avec une ville choisie, on ne suit pas la position (et on ne la redemande pas).
  const loc = useLocation(ready && !place);
  const now = useNow(30_000);
  const headingForSearch = !place && prefs.mode === 'ahead' ? loc.heading.heading : null;
  const search = useSearch(
    {
      position: place ?? loc.position,
      heading: headingForSearch,
      speedKmh: place ? 0 : loc.heading.speedKmh,
      fuel: prefs.fuel,
      radiusKm: prefs.radiusKm,
      mode: place ? 'around' : prefs.mode,
    },
    ready,
  );

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [sort, setSort] = useState<SortKey>('score');
  const [snap, setSnap] = useState<SheetSnap>('peek');
  const [filter, setFilter] = useState<FilterKey | 'sort' | 'place' | null>(null);
  const [navFor, setNavFor] = useState<LatLon | null>(null);
  const [wide, setWide] = useState(false);
  const [peekHeight, setPeekHeight] = useState(360);
  const peekRef = useRef<HTMLDivElement>(null);

  // Position refusée sans ville choisie : on n'affiche pas d'anciens résultats sous « Autour de moi ».
  const result = !place && loc.error ? null : (search.data?.result ?? null);
  const reference = result?.referencePrice ?? null;
  const detail = useStation(selectedId);
  const history = useStationHistory(selectedId);

  const mapModel = useMemo(
    () => (result && search.origin ? buildMapModel(search.origin, result) : null),
    [result, search.origin],
  );
  const recommended = result?.recommended ?? null;
  const list = useMemo(
    () => (result ? sortStations(result.stations, sort).filter((s) => s.id !== recommended?.id) : []),
    [result, sort, recommended],
  );
  const selectedRanked = result?.stations.find((s) => s.id === selectedId) ?? null;

  useLayoutEffect(() => {
    const onResize = () => setWide(window.innerWidth >= 900);
    onResize();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Hauteur « peek » = en-tête de liste + meilleur choix (la liste se découvre en tirant)
  useLayoutEffect(() => {
    const el = peekRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const h = el.getBoundingClientRect().height + 28 + 14;
      setPeekHeight(Math.min(Math.round(window.innerHeight * 0.55), Math.max(180, Math.round(h))));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [selectedId, result, search.loading, loc.error]);

  useEffect(() => {
    const onPop = () => setSelectedId(null);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const openStation = useCallback((id: string) => {
    haptics.tap();
    setSelectedId((prev) => {
      if (prev === null) window.history.pushState({ station: id }, '');
      return id;
    });
    setSnap('peek');
  }, []);

  const closeStation = useCallback(() => {
    if (window.history.state?.station) window.history.back();
    else setSelectedId(null);
  }, []);

  const launchNav = useCallback((station: LatLon, app: NavApp) => {
    haptics.tap();
    window.open(navigationUrl(app, station), '_blank', 'noopener');
  }, []);

  const go = useCallback(
    (station: LatLon | null) => {
      if (!station) return;
      if (prefs.navApp) launchNav(station, prefs.navApp);
      else setNavFor(station);
    },
    [prefs.navApp, launchNav],
  );

  const sourceAge = search.data ? ageHoursSince(search.data.meta.sourceUpdatedAt, new Date(now)) : null;
  const title = place
    ? place.name
    : loc.error
      ? 'Position indisponible'
      : prefs.mode === 'ahead' && headingForSearch !== null
        ? `Direction ${cardinalFr(headingForSearch)}`
        : 'Autour de moi';
  const subtitle = !place && loc.error
    ? 'Touchez pour choisir une ville'
    : !place && !loc.position
      ? 'Localisation…'
      : search.offline && search.fetchedAt
        ? `Hors ligne · résultats ${formatAge((now - search.fetchedAt) / 3_600_000)}`
        : sourceAge !== null
          ? `Prix officiels · mis à jour ${formatAge(sourceAge)}`
          : 'Recherche des stations…';

  const padding = wide ? { top: 40, bottom: 40, left: 440, right: 40 } : { top: 40, bottom: peekHeight + 16, left: 24, right: 24 };
  const nextRadius = RADII_KM.find((r) => r > prefs.radiusKm);

  let body: React.ReactNode;
  if (selectedId) {
    body = (
      <div ref={peekRef}>
        <StationDetail
          ranked={selectedRanked}
          station={detail.data?.station ?? null}
          referencePrice={reference}
          fuel={prefs.fuel}
          history={history}
          loading={detail.loading}
          error={detail.error}
          now={now}
          onGo={() => go(selectedRanked ?? detail.data?.station ?? null)}
          onBack={closeStation}
        />
      </div>
    );
  } else if (!result) {
    body = (
      <div ref={peekRef}>
        <StatusView
          locError={place ? null : loc.error}
          locating={!place && !loc.position}
          error={search.loading ? null : search.error}
          onRetry={search.retry}
          onSearchPlace={() => setFilter('place')}
        />
      </div>
    );
  } else {
    body = (
      <>
        <div ref={peekRef}>
          <div className="flex items-baseline gap-1.5 pb-3 text-[15px]">
            <span className="font-semibold">
              {result.totalInArea} station{result.totalInArea > 1 ? 's' : ''}
            </span>
            <span className="text-ink-3">·</span>
            <button type="button" onClick={() => setFilter('sort')} className="text-ink underline decoration-ink-3 underline-offset-2">
              Triées par {SORT_LABELS[sort]}
            </button>
            {search.loading && <span className="ml-auto size-2 animate-pulse rounded-full bg-accent" aria-label="Actualisation" />}
          </div>
          {recommended ? (
            <HeroCard
              station={recommended}
              referencePrice={reference}
              navApp={prefs.navApp}
              onGo={() => go(recommended)}
              onChangeNav={() => setNavFor(recommended)}
              onOpen={() => openStation(recommended.id)}
            />
          ) : (
            <div className="rounded-3xl border border-line p-5 text-center">
              <p className="text-[15px]">Aucune station avec un prix récent dans {result.radiusKm} km.</p>
              {nextRadius && (
                <button
                  type="button"
                  onClick={() => update({ radiusKm: nextRadius })}
                  className="mt-3 min-h-[52px] w-full rounded-full bg-accent text-[16px] font-semibold text-accent-ink"
                >
                  Élargir à {nextRadius} km
                </button>
              )}
            </div>
          )}
        </div>
        <div className="mt-2 divide-y divide-line">
          {list.map((s) => (
            <StationRow key={s.id} station={s} referencePrice={reference} onClick={() => openStation(s.id)} />
          ))}
        </div>
        {reference !== null && (
          <p className="pt-4 text-center text-[13px] text-ink-3">
            Prix moyen de la zone : <span className="num">{reference.toFixed(3).replace('.', ',')} €</span>
          </p>
        )}
        <Attribution updatedAgeHours={sourceAge} />
      </>
    );
  }

  return (
    <main className="fixed inset-0 flex flex-col overflow-hidden bg-bg">
      <TopBar
        title={title}
        subtitle={subtitle}
        heading={headingForSearch}
        manual={place !== null}
        fuel={prefs.fuel}
        radiusKm={prefs.radiusKm}
        mode={prefs.mode}
        onFilter={setFilter}
        onSearch={() => setFilter('place')}
      />

      <div className="relative flex-1 overflow-hidden">
        <MapView
          model={mapModel}
          me={place ? null : loc.position}
          selectedId={selectedId}
          focus={selectedId ? (selectedRanked ?? detail.data?.station ?? null) : null}
          onSelect={openStation}
          padding={padding}
        />
        <Sheet snap={snap} onSnapChange={setSnap} peekHeight={peekHeight}>
          {body}
        </Sheet>
      </div>

      <FilterSheet
        open={filter === 'fuel'}
        title="Carburant"
        value={prefs.fuel}
        options={SELECTABLE_FUELS.map((f) => ({ value: f, label: FUEL_LABELS[f] }))}
        onPick={(fuel) => {
          haptics.tap();
          update({ fuel });
          setFilter(null);
        }}
        onClose={() => setFilter(null)}
      />
      <FilterSheet
        open={filter === 'radius'}
        title="Rayon de recherche"
        value={prefs.radiusKm}
        options={RADII_KM.map((r) => ({ value: r, label: `${r} km` }))}
        onPick={(radiusKm) => {
          haptics.tap();
          update({ radiusKm });
          setFilter(null);
        }}
        onClose={() => setFilter(null)}
      />
      <FilterSheet
        open={filter === 'mode'}
        title="Recherche"
        value={prefs.mode}
        options={[
          { value: 'ahead', label: 'Devant moi', hint: 'Stations dans votre direction, sans demi-tour' },
          { value: 'around', label: 'Autour de moi', hint: 'Toutes les stations dans le rayon' },
        ]}
        footer={
          prefs.mode === 'ahead' && loc.heading.heading === null
            ? 'Direction inconnue pour l’instant : la recherche se fait en cercle. Le mode « devant moi » s’active dès 15 km/h.'
            : undefined
        }
        onPick={(mode) => {
          haptics.tap();
          update({ mode });
          setFilter(null);
        }}
        onClose={() => setFilter(null)}
      />
      <FilterSheet
        open={filter === 'sort'}
        title="Trier par"
        value={sort}
        options={[
          { value: 'score', label: 'Économie', hint: 'Gain net sur un plein, détour compris' },
          { value: 'price', label: 'Prix', hint: 'Le moins cher d’abord' },
          { value: 'distance', label: 'Distance', hint: 'La plus proche d’abord' },
        ]}
        onPick={(s) => {
          haptics.tap();
          setSort(s);
          setFilter(null);
          setSnap('full');
        }}
        onClose={() => setFilter(null)}
      />
      <PlaceSheet
        open={filter === 'place'}
        current={place}
        onPick={(p) => {
          haptics.tap();
          update({ place: p });
          setFilter(null);
          setSelectedId(null);
        }}
        onClose={() => setFilter(null)}
      />
      <NavPicker
        open={navFor !== null}
        current={prefs.navApp}
        onClose={() => setNavFor(null)}
        onPick={(app) => {
          update({ navApp: app });
          if (navFor) launchNav(navFor, app);
          setNavFor(null);
        }}
      />
    </main>
  );
}

function StatusView({
  locError,
  locating,
  error,
  onRetry,
  onSearchPlace,
}: {
  locError: string | null;
  locating: boolean;
  error: string | null;
  onRetry: () => void;
  onSearchPlace: () => void;
}) {
  if (locError) {
    const msg =
      locError === 'denied'
        ? 'Autorisez la localisation pour voir la meilleure station devant vous, ou cherchez une ville. La position est arrondie à ~100 m et n’est jamais conservée.'
        : locError === 'unsupported'
          ? 'Votre navigateur ne permet pas la géolocalisation.'
          : 'Position introuvable pour l’instant. Vérifiez que le GPS est activé.';
    return (
      <div className="py-2">
        <p className="text-[17px] font-semibold">Position indisponible</p>
        <p className="mt-1 text-[15px] text-ink-2">{msg}</p>
        <button type="button" onClick={onSearchPlace} className="mt-4 min-h-[56px] w-full rounded-full bg-accent text-[17px] font-semibold text-accent-ink">
          Rechercher une ville
        </button>
        <button type="button" onClick={() => window.location.reload()} className="mt-2 min-h-[52px] w-full rounded-full border border-line text-[16px] font-medium text-ink active:bg-surface-2">
          Réessayer la localisation
        </button>
      </div>
    );
  }
  if (error) {
    return (
      <div className="py-2">
        <p className="text-[17px] font-semibold">Serveur injoignable</p>
        <p className="mt-1 text-[15px] text-ink-2">Impossible de récupérer les prix ({error}).</p>
        <button type="button" onClick={onRetry} className="mt-4 min-h-[56px] w-full rounded-full bg-accent text-[17px] font-semibold text-accent-ink">
          Réessayer
        </button>
      </div>
    );
  }
  return (
    <div className="space-y-3 py-2" role="status" aria-label={locating ? 'Localisation…' : 'Recherche des stations…'}>
      <div className="h-4 w-40 animate-pulse rounded-full bg-surface-2" />
      <div className="h-36 animate-pulse rounded-3xl bg-surface-2" />
      <div className="h-12 animate-pulse rounded-2xl bg-surface-2" />
    </div>
  );
}
