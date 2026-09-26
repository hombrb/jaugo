'use client';
import type { LatLon, MapModel } from '@jaugo/core';
import * as maplibregl from 'maplibre-gl';
import { useEffect, useRef } from 'react';
import { FRESHNESS_VAR } from '@/lib/colors';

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
const MAX_LABELS = 10;
/** Encombrement d'une étiquette, en px, pour éviter les chevauchements. */
const LABEL_W = 84;
const LABEL_H = 38;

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
    // Crédit replié par défaut (le bouton « i » le déplie).
    m.once('load', () => container.current?.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show'));
    map.current = m;

    const addArea = () => {
      if (m.getSource('area')) return;
      m.addSource('area', { type: 'geojson', data: areaGeoJson(areaRef.current) });
      m.addLayer({ id: 'area-fill', type: 'fill', source: 'area', paint: { 'fill-color': prefersDark() ? '#ffffff' : '#111113', 'fill-opacity': prefersDark() ? 0.06 : 0.05 } });
      m.addLayer({
        id: 'area-line',
        type: 'line',
        source: 'area',
        paint: { 'line-color': prefersDark() ? '#ffffff' : '#111113', 'line-width': 1.2, 'line-opacity': 0.45, 'line-dasharray': [3, 2] },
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
          'circle-radius': 4,
          'circle-color': prefersDark() ? '#e4e4e7' : '#111113',
          'circle-stroke-color': prefersDark() ? '#1c1c1f' : '#ffffff',
          'circle-stroke-width': 2,
          'circle-opacity': 0.85,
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

  // Zone de recherche + pins. Les étiquettes de prix sont placées sans chevauchement
  // (dans l'ordre du score), les autres stations deviennent de simples points.
  const layoutRef = useRef<() => void>(() => {});
  layoutRef.current = () => {
    const m = map.current;
    if (!m) return;
    areaRef.current = model?.area ?? null;
    (m.getSource('area') as maplibregl.GeoJSONSource | undefined)?.setData(areaGeoJson(areaRef.current));

    const all = model?.pins ?? [];
    const ordered = [
      ...all.filter((p) => p.recommended || p.id === selectedRef.current),
      ...all.filter((p) => !p.recommended && p.id !== selectedRef.current && p.rank !== null),
    ];
    const placed: { x: number; y: number }[] = [];
    const labelled: typeof all = [];
    for (const pin of ordered) {
      if (labelled.length >= MAX_LABELS) break;
      const pt = m.project([pin.lon, pin.lat]);
      const forced = pin.recommended || pin.id === selectedRef.current;
      if (!forced && placed.some((q) => Math.abs(q.x - pt.x) < LABEL_W && Math.abs(q.y - pt.y) < LABEL_H)) continue;
      placed.push(pt);
      labelled.push(pin);
    }
    const labelledIds = new Set(labelled.map((p) => p.id));
    dotsRef.current = all.filter((p) => !labelledIds.has(p.id));
    (m.getSource('dots') as maplibregl.GeoJSONSource | undefined)?.setData(dotsGeoJson(dotsRef.current));

    for (const [id, { marker }] of markers.current) {
      if (!labelledIds.has(id)) {
        marker.remove();
        markers.current.delete(id);
      }
    }
    // Dessinés du moins bon au meilleur : le meilleur choix au premier plan.
    for (const pin of [...labelled].reverse()) {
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
      }
      entry.el.parentElement?.appendChild(entry.el);
      entry.el.textContent = pin.label;
      entry.el.style.setProperty('--dot', FRESHNESS_VAR[pin.freshness]);
      entry.el.dataset.recommended = String(pin.recommended);
      entry.el.dataset.selected = String(pin.id === selectedRef.current);
      entry.el.setAttribute('aria-label', `${pin.recommended ? 'Meilleur choix, ' : ''}station à ${pin.label} €`);
    }
  };

  useEffect(() => {
    layoutRef.current();
  }, [model, selectedId]);

  useEffect(() => {
    const m = map.current;
    if (!m) return;
    const relayout = () => layoutRef.current();
    m.on('zoomend', relayout);
    m.on('moveend', relayout);
    return () => {
      m.off('zoomend', relayout);
      m.off('moveend', relayout);
    };
  }, []);

  // Cadrage : sur la station ouverte, sinon sur la zone de recherche
  useEffect(() => {
    const m = map.current;
    if (!m || !model || model.area.length < 3) return;
    if (focusRef.current) {
      const f = focusRef.current;
      m.flyTo({ center: [f.lon, f.lat], zoom: Math.max(m.getZoom(), 14), padding: paddingRef.current, duration: 600 });
      return;
    }
    const b = new maplibregl.LngLatBounds();
    for (const [lon, lat] of model.area) b.extend([lon, lat]);
    // flyTo({ padding }) laisse ce padding sur la carte ; fitBounds l'ajouterait au sien.
    m.setPadding({ top: 0, bottom: 0, left: 0, right: 0 });
    m.fitBounds(b, { padding: paddingRef.current, duration: 700, maxZoom: 15 });
    // La hauteur de la feuille change quand son contenu arrive : on recadre avec le nouveau padding.
  }, [model, focus, padding.top, padding.bottom, padding.left, padding.right]);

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
      properties: { id: p.id },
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
