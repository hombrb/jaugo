'use client';
import type { LatLon, MapModel } from '@jaugo/core';
import * as maplibregl from 'maplibre-gl';
import { useEffect, useRef } from 'react';
import { LEVEL_HEX } from '@/lib/colors';

/**
 * Implémentation web de la carte (MapLibre + tuiles OpenFreeMap).
 * Elle ne fait qu'afficher un MapModel calculé par core ; l'app Expo aura sa propre implémentation.
 */
export interface MapViewProps {
  model: MapModel | null;
  me: LatLon | null;
  selectedId: string | null;
  focus: LatLon | null;
  onSelect: (id: string) => void;
  padding: { top: number; bottom: number; left: number; right: number };
}

const STYLES = {
  light: 'https://tiles.openfreemap.org/styles/positron',
  dark: 'https://tiles.openfreemap.org/styles/dark',
};
const FRANCE: [number, number] = [2.35, 46.6];
/** Nombre max d'étiquettes de prix ; les autres stations sont des points colorés. */
const MAX_LABELS = 12;

// Worker servi depuis /public (voir scripts/copy-maplibre-worker.mjs).
maplibregl.setWorkerUrl('/maplibre/maplibre-gl-worker.mjs');

function prefersDark() {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export function MapView({ model, me, selectedId, focus, onSelect, padding }: MapViewProps) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const markers = useRef(new Map<string, { marker: maplibregl.Marker; el: HTMLDivElement }>());
  const meMarker = useRef<maplibregl.Marker | null>(null);
  const areaRef = useRef<MapModel['area'] | null>(null);
  const dotsRef = useRef<MapModel['pins']>([]);
  const focusRef = useRef(focus);
  focusRef.current = focus;
  const selectedRef = useRef(selectedId);
  selectedRef.current = selectedId;
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const paddingRef = useRef(padding);
  paddingRef.current = padding;

  // Création de la carte
  useEffect(() => {
    if (!container.current) return;
    const m = new maplibregl.Map({
      container: container.current,
      style: prefersDark() ? STYLES.dark : STYLES.light,
      center: FRANCE,
      zoom: 5,
      attributionControl: false,
      pitchWithRotate: false,
      dragRotate: false,
    });
    m.touchZoomRotate.disableRotation();
    m.addControl(new maplibregl.AttributionControl({ compact: true }), 'top-right');
    map.current = m;

    const addArea = () => {
      if (m.getSource('area')) return;
      m.addSource('area', { type: 'geojson', data: areaGeoJson(areaRef.current) });
      m.addLayer({ id: 'area-fill', type: 'fill', source: 'area', paint: { 'fill-color': '#2563eb', 'fill-opacity': 0.08 } });
      m.addLayer({
        id: 'area-line',
        type: 'line',
        source: 'area',
        paint: { 'line-color': '#2563eb', 'line-width': 1.5, 'line-opacity': 0.5, 'line-dasharray': [2, 2] },
      });
    };
    const addDots = () => {
      if (m.getSource('dots')) return;
      m.addSource('dots', { type: 'geojson', data: dotsGeoJson(dotsRef.current) });
      m.addLayer({
        id: 'dots',
        type: 'circle',
        source: 'dots',
        paint: {
          'circle-radius': 6,
          'circle-color': ['get', 'color'],
          'circle-stroke-color': '#ffffff',
          'circle-stroke-width': 2,
        },
      });
    };
    m.on('style.load', () => {
      addArea();
      addDots();
    });
    m.on('click', 'dots', (e) => {
      const id = e.features?.[0]?.properties?.id;
      if (typeof id === 'string') onSelectRef.current(id);
    });
    m.on('mouseenter', 'dots', () => (m.getCanvas().style.cursor = 'pointer'));
    m.on('mouseleave', 'dots', () => (m.getCanvas().style.cursor = ''));

    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onScheme = () => m.setStyle(mq.matches ? STYLES.dark : STYLES.light);
    mq.addEventListener('change', onScheme);
    return () => {
      mq.removeEventListener('change', onScheme);
      m.remove();
      map.current = null;
      markers.current.clear();
      meMarker.current = null;
    };
  }, []);

  // Zone de recherche + pins
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    areaRef.current = model?.area ?? null;
    const src = m.getSource('area') as maplibregl.GeoJSONSource | undefined;
    src?.setData(areaGeoJson(areaRef.current));

    // Les pins arrivent triés par score : étiquettes pour les meilleurs, points pour le reste.
    const all = model?.pins ?? [];
    const labelled = all.filter((p, i) => p.recommended || p.id === selectedRef.current || (i < MAX_LABELS && p.rank !== null));
    const labelledIds = new Set(labelled.map((p) => p.id));
    dotsRef.current = all.filter((p) => !labelledIds.has(p.id));
    (m.getSource('dots') as maplibregl.GeoJSONSource | undefined)?.setData(dotsGeoJson(dotsRef.current));

    const next = labelledIds;
    for (const [id, { marker }] of markers.current) {
      if (!next.has(id)) {
        marker.remove();
        markers.current.delete(id);
      }
    }
    // Les moins chers sont dessinés en dernier (au-dessus).
    const pins = [...labelled].sort((a, b) => (b.rank ?? 2) - (a.rank ?? 2) || Number(a.recommended) - Number(b.recommended));
    for (const pin of pins) {
      let entry = markers.current.get(pin.id);
      if (!entry) {
        const el = document.createElement('div');
        el.className = 'jaugo-pin';
        el.setAttribute('role', 'button');
        el.addEventListener('click', (e) => {
          e.stopPropagation();
          onSelectRef.current(pin.id);
        });
        const marker = new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat([pin.lon, pin.lat]).addTo(m);
        entry = { marker, el };
        markers.current.set(pin.id, entry);
      } else {
        // Réordonne dans le DOM pour respecter l'empilement
        entry.el.parentElement?.appendChild(entry.el);
      }
      entry.el.textContent = pin.label;
      entry.el.style.background = LEVEL_HEX[pin.level];
      entry.el.dataset.recommended = String(pin.recommended);
      entry.el.setAttribute('aria-label', `Station à ${pin.label} €`);
    }
    // La recommandation toujours au premier plan
    const rec = model?.pins.find((p) => p.recommended);
    if (rec) {
      const el = markers.current.get(rec.id)?.el;
      el?.parentElement?.appendChild(el);
    }
  }, [model, selectedId]);

  // Cadrage sur la zone de recherche à chaque nouveau résultat
  useEffect(() => {
    const m = map.current;
    if (!m || !model || model.area.length < 3) return;
    if (focusRef.current) {
      m.easeTo({ center: [focusRef.current.lon, focusRef.current.lat], padding: paddingRef.current, duration: 400 });
      return;
    }
    const b = new maplibregl.LngLatBounds();
    for (const [lon, lat] of model.area) b.extend([lon, lat]);
    m.fitBounds(b, { padding: paddingRef.current, duration: 700, maxZoom: 15 });
    // La hauteur de la feuille change quand son contenu arrive : on recadre avec le nouveau padding.
  }, [model, padding.top, padding.bottom, padding.left, padding.right]);

  // Sélection
  useEffect(() => {
    for (const [id, { el }] of markers.current) el.dataset.selected = String(id === selectedId);
  }, [selectedId, model]);

  // Position de l'utilisateur
  useEffect(() => {
    const m = map.current;
    if (!m || !me) return;
    if (!meMarker.current) {
      const el = document.createElement('div');
      el.className = 'jaugo-me';
      el.setAttribute('aria-label', 'Votre position');
      meMarker.current = new maplibregl.Marker({ element: el }).setLngLat([me.lon, me.lat]).addTo(m);
      if (!model) m.jumpTo({ center: [me.lon, me.lat], zoom: 12 });
    } else {
      meMarker.current.setLngLat([me.lon, me.lat]);
    }
  }, [me, model]);

  // Focus sur une station (fiche ouverte)
  useEffect(() => {
    const m = map.current;
    if (!m || !focus) return;
    m.flyTo({ center: [focus.lon, focus.lat], zoom: Math.max(m.getZoom(), 14), padding: paddingRef.current, duration: 600 });
  }, [focus]);

  // MapLibre force `position: relative` sur son conteneur : on l'enveloppe.
  return (
    <div className="absolute inset-0">
      <div ref={container} className="h-full w-full" aria-label="Carte des stations" />
    </div>
  );
}

function dotsGeoJson(pins: MapModel['pins']) {
  return {
    type: 'FeatureCollection' as const,
    features: pins.map((p) => ({
      type: 'Feature' as const,
      properties: { id: p.id, color: LEVEL_HEX[p.level] },
      geometry: { type: 'Point' as const, coordinates: [p.lon, p.lat] },
    })),
  };
}

function areaGeoJson(area: MapModel['area'] | null) {
  return {
    type: 'FeatureCollection' as const,
    features:
      area && area.length > 3
        ? [{ type: 'Feature' as const, properties: {}, geometry: { type: 'Polygon' as const, coordinates: [area] } }]
        : [],
  };
}
