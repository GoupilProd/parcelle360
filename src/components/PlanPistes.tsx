// Toutes les pistes numérotées sur le plan IGN et le cadastre.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Camera, GeoJSONSource, Layer, Map, RasterSource, type CameraRef } from '@maplibre/maplibre-react-native';
import type { Parcel } from '../api/cadastre';
import { bbox, pointOnSurface } from '../geo/geometry';
import { reperesNumerotes, zoomPour } from '../geo/reperes';
import { ATTRIBUTION, BASE_STYLE, LABEL_FONT, TILES } from '../map/tiles';
import { useTheme } from '../ThemeProvider';

export type PisteCarte = { rang: number; parcel: Parcel };
type Zone = [number, number, number, number];

const englobe = (pistes: PisteCarte[]): Zone =>
  pistes.map((p) => bbox(p.parcel.geometry) as Zone).reduce((a, b) => [
    Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3]),
  ]);

export function PlanPistes({ pistes, choisie, zoom, onChoisir, largeur, hauteur, masque }: {
  pistes: PisteCarte[]; choisie: number; zoom: { rang: number; cle: number } | null; onChoisir: (rang: number) => void;
  largeur: number; hauteur: number; /** Hauteur du bas de la carte cachée par la liste. */ masque: number;
}) {
  const { colors: c, mode } = useTheme();
  const camera = useRef<CameraRef>(null);
  const contours = useMemo<GeoJSON.FeatureCollection>(() => ({
    type: 'FeatureCollection',
    features: pistes.map((p) => ({ type: 'Feature', properties: { rang: p.rang }, geometry: p.parcel.geometry })),
  }), [pistes]);
  const points = useMemo(() => pistes.flatMap((p) => {
    const at = pointOnSurface(p.parcel.geometry);
    return at ? [{ rang: p.rang, at: at as [number, number] }] : [];
  }), [pistes]);
  const [depart] = useState(() => ({ bounds: englobe(pistes), padding: { top: 34, bottom: masque + 34, left: 34, right: 34 } }));
  const [niveau, setNiveau] = useState(() => zoomPour(depart.bounds, largeur - 68, hauteur - masque - 68));
  // Seuls les numéros lisibles sont écrits. Les autres pistes restent visibles, en petits points.
  const reperes = useMemo<GeoJSON.FeatureCollection>(() => {
    const numerotes = reperesNumerotes(points, choisie, niveau);
    return {
      type: 'FeatureCollection',
      features: points.map((p) => ({ type: 'Feature', properties: { rang: p.rang, texte: numerotes.has(p.rang) ? String(p.rang) : '', grand: numerotes.has(p.rang) ? 1 : 0 }, geometry: { type: 'Point', coordinates: p.at } })),
    };
  }, [points, choisie, niveau]);

  // Toucher une ligne de la liste rapproche la carte ; toucher un numéro la laisse en place.
  const cache = useRef(masque);
  useEffect(() => { cache.current = masque; }, [masque]);
  useEffect(() => {
    if (!zoom) return;
    const piste = pistes.find((p) => p.rang === zoom.rang);
    if (!piste) return;
    try {
      camera.current?.fitBounds(bbox(piste.parcel.geometry) as Zone, { padding: { top: 40, bottom: cache.current + 40, left: 70, right: 70 }, duration: 900 });
    } catch {
      // carte pas encore prête
    }
  }, [zoom, pistes]);

  const active: ['==', ['get', string], number] = ['==', ['get', 'rang'], choisie];
  const grand: ['==', ['get', string], number] = ['==', ['get', 'grand'], 1];
  return (
    <Map style={{ flex: 1 }} androidView="texture" mapStyle={BASE_STYLE} logo={false} touchPitch={false} touchRotate={false}
      attributionPosition={{ bottom: masque + 6, left: 6 }}
      onRegionDidChange={(e) => setNiveau(Math.round(e.nativeEvent.zoom * 4) / 4)}>
      <Camera ref={camera} maxZoom={19}
        initialViewState={depart} />
      <RasterSource id="pistes-plan" tiles={[TILES.plan]} tileSize={256} maxzoom={19} attribution={ATTRIBUTION}>
        <Layer id="pistes-plan" type="raster"
          paint={{ 'raster-brightness-max': mode === 'dark' ? 0.6 : 1, 'raster-saturation': mode === 'dark' ? -0.6 : -0.35 }} />
      </RasterSource>
      <RasterSource id="pistes-cadastre" tiles={[TILES.cadastre]} tileSize={256} minzoom={14} maxzoom={19}>
        <Layer id="pistes-cadastre" type="raster" />
      </RasterSource>
      <GeoJSONSource id="pistes-contours" data={contours}>
        <Layer id="pistes-fond" type="fill" paint={{ 'fill-color': c.selectionFill, 'fill-opacity': 0.55 }} />
        <Layer id="pistes-trait" type="line" paint={{ 'line-color': c.selection, 'line-width': ['case', active, 5, 2.5] }} />
      </GeoJSONSource>
      <GeoJSONSource id="pistes-reperes" data={reperes}
        onPress={(e) => {
          const rang = Number(e.nativeEvent.features[0]?.properties?.rang);
          if (rang) onChoisir(rang);
        }}>
        <Layer id="pistes-rond" type="circle" layout={{ 'circle-sort-key': ['case', active, 1000, grand, 500, 0] }}
          paint={{
            'circle-radius': ['case', active, 18, grand, 14, 5], 'circle-color': ['case', active, c.pin, c.primary],
            'circle-stroke-color': c.surface, 'circle-stroke-width': ['case', grand, 2.5, 1.5],
          }} />
        <Layer id="pistes-numero" type="symbol"
          layout={{ 'text-field': ['get', 'texte'], 'text-font': LABEL_FONT, 'text-size': ['case', active, 18, 14], 'text-allow-overlap': true, 'text-ignore-placement': true,
            'symbol-sort-key': ['case', active, 1000, ['-', 0, ['get', 'rang']]] }}
          paint={{ 'text-color': ['case', active, c.onPin, c.onPrimary] }} />
      </GeoJSONSource>
    </Map>
  );
}
