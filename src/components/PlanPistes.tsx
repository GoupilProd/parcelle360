// Toutes les pistes numérotées sur le plan IGN et le cadastre.
import { useEffect, useMemo, useRef } from 'react';
import { Camera, GeoJSONSource, Layer, Map, RasterSource, type CameraRef } from '@maplibre/maplibre-react-native';
import type { Parcel } from '../api/cadastre';
import { bbox, pointOnSurface } from '../geo/geometry';
import { ATTRIBUTION, BASE_STYLE, LABEL_FONT, TILES } from '../map/tiles';
import { useTheme } from '../ThemeProvider';

export type PisteCarte = { rang: number; parcel: Parcel };
type Zone = [number, number, number, number];

const englobe = (pistes: PisteCarte[]): Zone =>
  pistes.map((p) => bbox(p.parcel.geometry) as Zone).reduce((a, b) => [
    Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3]),
  ]);

export function PlanPistes({ pistes, choisie, zoom, onChoisir }: {
  pistes: PisteCarte[]; choisie: number; zoom: { rang: number; cle: number } | null; onChoisir: (rang: number) => void;
}) {
  const { colors: c, mode } = useTheme();
  const camera = useRef<CameraRef>(null);
  const contours = useMemo<GeoJSON.FeatureCollection>(() => ({
    type: 'FeatureCollection',
    features: pistes.map((p) => ({ type: 'Feature', properties: { rang: p.rang }, geometry: p.parcel.geometry })),
  }), [pistes]);
  const reperes = useMemo<GeoJSON.FeatureCollection>(() => ({
    type: 'FeatureCollection',
    features: pistes.flatMap((p) => {
      const at = pointOnSurface(p.parcel.geometry);
      return at ? [{ type: 'Feature' as const, properties: { rang: p.rang, texte: String(p.rang) }, geometry: { type: 'Point' as const, coordinates: at } }] : [];
    }),
  }), [pistes]);

  // Toucher une ligne de la liste rapproche la carte ; toucher un numéro la laisse en place.
  useEffect(() => {
    if (!zoom) return;
    const piste = pistes.find((p) => p.rang === zoom.rang);
    if (!piste) return;
    try {
      camera.current?.fitBounds(bbox(piste.parcel.geometry) as Zone, { padding: { top: 70, bottom: 70, left: 70, right: 70 }, duration: 900 });
    } catch {
      // carte pas encore prête
    }
  }, [zoom, pistes]);

  const active: ['==', ['get', string], number] = ['==', ['get', 'rang'], choisie];
  return (
    <Map style={{ flex: 1 }} androidView="texture" mapStyle={BASE_STYLE} logo={false} touchPitch={false} touchRotate={false}
      attributionPosition={{ bottom: 6, left: 6 }}>
      <Camera ref={camera} maxZoom={19}
        initialViewState={{ bounds: englobe(pistes), padding: { top: 46, bottom: 46, left: 46, right: 46 } }} />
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
        <Layer id="pistes-rond" type="circle" layout={{ 'circle-sort-key': ['case', active, 1000, ['-', 0, ['get', 'rang']]] }}
          paint={{
            'circle-radius': ['case', active, 18, 13], 'circle-color': ['case', active, c.pin, c.primary],
            'circle-stroke-color': c.surface, 'circle-stroke-width': 2.5,
          }} />
        <Layer id="pistes-numero" type="symbol"
          layout={{ 'text-field': ['get', 'texte'], 'text-font': LABEL_FONT, 'text-size': ['case', active, 18, 14], 'text-allow-overlap': true, 'text-ignore-placement': true,
            'symbol-sort-key': ['case', active, 1000, ['-', 0, ['get', 'rang']]] }}
          paint={{ 'text-color': ['case', active, c.onPin, c.onPrimary] }} />
      </GeoJSONSource>
    </Map>
  );
}
