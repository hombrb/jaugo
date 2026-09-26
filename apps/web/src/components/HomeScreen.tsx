'use client';
import {
  ageHoursSince,
  buildMapModel,
  navigationUrl,
  RADII_KM,
  sortStations,
  type NavApp,
  type LatLon,
  type RankedStation,
  type SortKey,
} from '@jaugo/core';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { haptics } from '@/adapters';
import { useLocation } from '@/hooks/useLocation';
import { useNow } from '@/hooks/useNow';
import { usePreferences } from '@/hooks/usePreferences';
import { useSearch } from '@/hooks/useSearch';
import { useStation } from '@/hooks/useStation';
import { cx } from '@/lib/cx';
import { Attribution } from './Attribution';
import { ContextPill } from './ContextPill';
import { Gauge } from './Gauge';
import { HeroCard } from './HeroCard';
import { MapView } from './MapView';
import { NavPicker } from './NavPicker';
import { SettingsPanel } from './SettingsPanel';
import { Sheet, type SheetSnap } from './Sheet';
import { StationDetail } from './StationDetail';
import { StationRow } from './StationRow';

const SORTS: { key: SortKey; label: string }[] = [
  { key: 'score', label: 'Économie' },
  { key: 'price', label: 'Prix' },
  { key: 'distance', label: 'Distance' },
];

/**
 * Écran principal. Composant d'orchestration : la logique vit dans les hooks et dans @jaugo/core.
 */
export function HomeScreen() {
  const { prefs, update, ready } = usePreferences();
  const loc = useLocation(true);
  const now = useNow(30_000);
  const headingForSearch = prefs.mode === 'ahead' ? loc.heading.heading : null;
  const search = useSearch(
    {
      position: loc.position,
      heading: headingForSearch,
      speedKmh: loc.heading.speedKmh,
      fuel: prefs.fuel,
      radiusKm: prefs.radiusKm,
      mode: prefs.mode,
    },
    ready,
  );

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [sort, setSort] = useState<SortKey>('score');
  const [snap, setSnap] = useState<SheetSnap>('peek');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [navFor, setNavFor] = useState<LatLon | null>(null);
  const [wide, setWide] = useState(false);
  const [peekHeight, setPeekHeight] = useState(420);
  const peekRef = useRef<HTMLDivElement>(null);

  const result = search.data?.result ?? null;
  const detail = useStation(selectedId);

  const mapModel = useMemo(
    () => (result && search.origin ? buildMapModel(search.origin, result) : null),
    [result, search.origin],
  );
  const recommended = result?.recommended ?? null;
  const alternatives = useMemo(
    () => (result ? result.stations.filter((s) => !s.excluded && s.id !== recommended?.id).slice(0, 3) : []),
    [result, recommended],
  );
  const sorted = useMemo(() => (result ? sortStations(result.stations, sort) : []), [result, sort]);
  const selectedRanked = result?.stations.find((s) => s.id === selectedId) ?? null;
  const gaugeValue = useMemo(() => {
    const rank = mapModel?.pins.find((p) => p.recommended)?.rank;
    return rank === null || rank === undefined ? 0.5 : 1 - rank;
  }, [mapModel]);

  useLayoutEffect(() => {
    const update = () => setWide(window.innerWidth >= 900);
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  // Hauteur « peek » = carte héro + 3 alternatives
  useLayoutEffect(() => {
    const el = peekRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const h = el.getBoundingClientRect().height + 28 + 12;
      setPeekHeight(Math.min(Math.round(window.innerHeight * 0.62), Math.max(220, Math.round(h))));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [selectedId, result, search.loading, loc.error]);

  // Bouton retour du navigateur ferme la fiche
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
  const padding = wide
    ? { top: 90, bottom: 40, left: 440, right: 40 }
    : { top: 80, bottom: peekHeight + 16, left: 30, right: 30 };

  const nextRadius = RADII_KM.find((r) => r > prefs.radiusKm);

  let body: React.ReactNode;
  if (selectedId) {
    body = (
      <div ref={peekRef}>
        <StationDetail
          ranked={selectedRanked}
          station={detail.data?.station ?? null}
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
        <StatusCard
          locError={loc.error}
          locating={!loc.position}
          loading={search.loading || (!!loc.position && !search.error)}
          error={search.error}
          onRetry={search.retry}
        />
      </div>
    );
  } else {
    body = (
      <>
        <div ref={peekRef} className="space-y-2">
          {recommended ? (
            <HeroCard
              station={recommended}
              gaugeValue={gaugeValue}
              navApp={prefs.navApp}
              onGo={() => go(recommended)}
              onChangeNav={() => setNavFor(recommended)}
              onOpen={() => openStation(recommended.id)}
            />
          ) : (
            <div className="rounded-3xl bg-surface p-5 text-center ring-1 ring-line">
              <p className="text-lg font-semibold">Aucune station avec un prix récent dans {result.radiusKm} km</p>
              {nextRadius && (
                <button
                  type="button"
                  onClick={() => update({ radiusKm: nextRadius })}
                  className="mt-3 min-h-[60px] w-full rounded-2xl bg-accent text-lg font-bold text-white"
                >
                  Élargir à {nextRadius} km
                </button>
              )}
            </div>
          )}
          {alternatives.length > 0 && (
            <div className="rounded-3xl bg-surface p-1 ring-1 ring-line" aria-label="Alternatives">
              {alternatives.map((s) => (
                <StationRow key={s.id} station={s} onClick={() => openStation(s.id)} />
              ))}
            </div>
          )}
        </div>

        <div className="mt-4 flex items-center justify-between px-1">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-ink-3">
            {result.totalInArea} station{result.totalInArea > 1 ? 's' : ''}
            {result.referencePrice !== null && (
              <span className="num normal-case"> · moyenne {result.referencePrice.toFixed(3).replace('.', ',')} €</span>
            )}
          </h2>
        </div>
        <div className="mt-2 grid grid-cols-3 gap-1 rounded-2xl bg-surface p-1 ring-1 ring-line" role="tablist" aria-label="Trier par">
          {SORTS.map((s) => (
            <button
              key={s.key}
              type="button"
              role="tab"
              aria-selected={sort === s.key}
              onClick={() => {
                haptics.tap();
                setSort(s.key);
                setSnap('full');
              }}
              className={cx('min-h-[48px] rounded-xl text-[15px] font-semibold', sort === s.key ? 'bg-ink text-surface' : 'text-ink-2')}
            >
              {s.label}
            </button>
          ))}
        </div>
        <div className="mt-2 rounded-3xl bg-surface p-1 ring-1 ring-line">
          {sorted.map((s) => (
            <StationRow key={s.id} station={s} onClick={() => openStation(s.id)} />
          ))}
        </div>
        <Attribution updatedAgeHours={sourceAge} />
      </>
    );
  }

  return (
    <main className="fixed inset-0 overflow-hidden">
      <MapView
        model={mapModel}
        me={loc.position}
        selectedId={selectedId}
        focus={selectedRanked ?? (detail.data?.station ?? null)}
        onSelect={openStation}
        padding={padding}
      />

      <div className="pointer-events-none absolute inset-0">
        <div className="absolute inset-x-0 top-0 flex flex-col items-center gap-2 px-3 pt-[calc(env(safe-area-inset-top)+12px)]">
          <ContextPill
            heading={headingForSearch}
            headingSource={loc.heading.source}
            modeAhead={prefs.mode === 'ahead'}
            fuel={prefs.fuel}
            radiusKm={prefs.radiusKm}
            onClick={() => setSettingsOpen(true)}
          />
          {search.offline && search.fetchedAt && (
            <div className="pointer-events-auto rounded-full bg-mid px-3 py-1.5 text-sm font-semibold text-white shadow" role="status">
              Hors ligne · résultats {formatSince(now - search.fetchedAt)}
            </div>
          )}
        </div>

        <Sheet
          snap={snap}
          onSnapChange={setSnap}
          peekHeight={peekHeight}
          header={
            search.loading && result ? <div className="mx-auto mb-1 h-0.5 w-16 animate-pulse rounded bg-accent" aria-label="Actualisation" /> : null
          }
        >
          {body}
        </Sheet>
      </div>

      <SettingsPanel
        open={settingsOpen}
        fuel={prefs.fuel}
        radiusKm={prefs.radiusKm}
        mode={prefs.mode}
        headingAvailable={loc.heading.heading !== null}
        onChange={(patch) => {
          haptics.tap();
          update(patch);
        }}
        onClose={() => setSettingsOpen(false)}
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

function formatSince(ms: number): string {
  const min = Math.round(ms / 60_000);
  if (min < 2) return 'à l’instant';
  if (min < 60) return `d’il y a ${min} min`;
  return `d’il y a ${Math.round(min / 60)} h`;
}

function StatusCard({
  locError,
  locating,
  loading,
  error,
  onRetry,
}: {
  locError: string | null;
  locating: boolean;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}) {
  if (locError) {
    const msg =
      locError === 'denied'
        ? 'Autorisez la localisation pour voir la meilleure station devant vous. Votre position reste sur votre appareil, arrondie à ~100 m pour la recherche.'
        : locError === 'unsupported'
          ? 'Votre navigateur ne permet pas la géolocalisation.'
          : 'Position introuvable pour l’instant. Vérifiez que le GPS est activé.';
    return (
      <div className="rounded-3xl bg-surface p-5 text-center ring-1 ring-line">
        <p className="text-lg font-semibold">Localisation nécessaire</p>
        <p className="mt-2 text-ink-2">{msg}</p>
        <button type="button" onClick={() => window.location.reload()} className="mt-4 min-h-[60px] w-full rounded-2xl bg-accent text-lg font-bold text-white">
          Réessayer
        </button>
      </div>
    );
  }
  if (error && !loading) {
    return (
      <div className="rounded-3xl bg-surface p-5 text-center ring-1 ring-line">
        <p className="text-lg font-semibold">Serveur injoignable</p>
        <p className="mt-2 text-ink-2">Impossible de récupérer les prix ({error}).</p>
        <button type="button" onClick={onRetry} className="mt-4 min-h-[60px] w-full rounded-2xl bg-accent text-lg font-bold text-white">
          Réessayer
        </button>
      </div>
    );
  }
  return (
    <div className="flex flex-col items-center rounded-3xl bg-surface p-6 text-center ring-1 ring-line" role="status">
      <div className="text-ink">
        <Gauge value={0} color="#2563eb" loading size={96} />
      </div>
      <p className="mt-2 text-lg font-semibold">{locating ? 'Localisation…' : loading ? 'Recherche des stations…' : 'Préparation…'}</p>
    </div>
  );
}
