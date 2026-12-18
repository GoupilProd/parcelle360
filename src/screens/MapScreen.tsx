import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Camera, GeoJSONSource, Layer, Map, RasterSource, type CameraRef } from '@maplibre/maplibre-react-native';
import * as Location from 'expo-location';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { parcelAt, parcelLabel, type Parcel } from '../api/cadastre';
import type { ParcelData } from '../state/useParcelData';
import { useFavorites } from '../state/favorites';
import { ATTRIBUTION, BASE_STYLE, TILES } from '../map/tiles';
import { bbox, formatM, formatM2, pathLengthM, ringAreaM2, type LngLat } from '../geo/geometry';
import { colors, shadow } from '../theme';
import { Button, Eyebrow, Kpi, Loading } from '../components/ui';
import { IconClose, IconLocate, IconRuler, IconSearch, IconStar, Logo } from '../components/icons';

export type MapFocus = { key: number; center?: LngLat; zoom?: number; parcel?: Parcel };

type Props = {
  parcel: Parcel | null;
  data: ParcelData | null;
  focus: MapFocus | null;
  measureRequest: number;
  onSelectParcel: (p: Parcel | null) => void;
  onOpenFiche: () => void;
  onOpenSearch: () => void;
};

const MIN_PARCEL_ZOOM = 15;

export function MapScreen({ parcel, data, focus, measureRequest, onSelectParcel, onOpenFiche, onOpenSearch }: Props) {
  const insets = useSafeAreaInsets();
  const camera = useRef<CameraRef>(null);
  const [base, setBase] = useState<'plan' | 'ortho'>('plan');
  const [cadastre, setCadastre] = useState(true);
  const [zoom, setZoom] = useState(5);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [me, setMe] = useState<LngLat | null>(null);
  const [measuring, setMeasuring] = useState(false);
  const [measureMode, setMeasureMode] = useState<'distance' | 'surface'>('distance');
  const [points, setPoints] = useState<LngLat[]>([]);
  const { isFavorite, toggle } = useFavorites();

  // Recentrage demandé par un autre écran (recherche, favoris…)
  useEffect(() => {
    if (!focus) return;
    const t = setTimeout(() => {
      try {
        if (focus.parcel) {
          const [w, s, e, n] = bbox(focus.parcel.geometry);
          camera.current?.fitBounds([w, s, e, n], { padding: { top: 140, bottom: 280, left: 40, right: 40 }, duration: 900 });
        } else if (focus.center) {
          camera.current?.flyTo({ center: focus.center, zoom: focus.zoom ?? 17, duration: 1200 });
        }
      } catch {
        // carte pas encore prête
      }
    }, 50);
    return () => clearTimeout(t);
  }, [focus?.key]);

  useEffect(() => {
    if (measureRequest > 0) {
      setMeasuring(true);
      setMeasureMode('distance');
      setPoints([]);
    }
  }, [measureRequest]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  const onPress = async (lngLat: LngLat) => {
    if (measuring) {
      setPoints((p) => [...p, lngLat]);
      return;
    }
    if (zoom < MIN_PARCEL_ZOOM) {
      setToast('Zoomez davantage pour sélectionner une parcelle');
      return;
    }
    setBusy(true);
    try {
      const p = await parcelAt(lngLat);
      if (p) onSelectParcel(p);
      else {
        onSelectParcel(null);
        setToast('Aucune parcelle cadastrée à cet endroit');
      }
    } catch {
      setToast('Cadastre injoignable. Vérifiez la connexion.');
    } finally {
      setBusy(false);
    }
  };

  const locate = async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setToast('Autorisez la localisation dans les réglages');
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const c: LngLat = [pos.coords.longitude, pos.coords.latitude];
      setMe(c);
      camera.current?.flyTo({ center: c, zoom: 17.5, duration: 1200 });
    } catch {
      setToast('Position indisponible');
    }
  };

  const selection = useMemo<GeoJSON.FeatureCollection>(
    () => ({ type: 'FeatureCollection', features: parcel ? [{ type: 'Feature', properties: {}, geometry: parcel.geometry }] : [] }),
    [parcel],
  );

  const buildings = useMemo<GeoJSON.FeatureCollection>(
    () => ({
      type: 'FeatureCollection',
      features:
        data?.buildings.status === 'ok'
          ? data.buildings.data.map((b) => ({ type: 'Feature', properties: {}, geometry: b.geometry }))
          : [],
    }),
    [data?.buildings],
  );

  const measureGeo = useMemo<GeoJSON.FeatureCollection>(() => {
    const features: GeoJSON.Feature[] = points.map((p) => ({ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: p } }));
    if (points.length >= 2) {
      const coords = measureMode === 'surface' && points.length >= 3 ? [...points, points[0]] : points;
      features.push({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: coords } });
    }
    if (measureMode === 'surface' && points.length >= 3) {
      features.push({ type: 'Feature', properties: { fill: 1 }, geometry: { type: 'Polygon', coordinates: [[...points, points[0]]] } });
    }
    return { type: 'FeatureCollection', features };
  }, [points, measureMode]);

  const meGeo = useMemo<GeoJSON.FeatureCollection>(
    () => ({ type: 'FeatureCollection', features: me ? [{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: me } }] : [] }),
    [me],
  );

  const measureValue =
    measureMode === 'distance'
      ? formatM(pathLengthM(points))
      : points.length >= 3
        ? formatM2(ringAreaM2([...points, points[0]]))
        : '—';
  const measureSub =
    measureMode === 'distance'
      ? `${points.length} point${points.length > 1 ? 's' : ''}`
      : points.length >= 3
        ? `Périmètre ${formatM(pathLengthM([...points, points[0]]))}`
        : 'Posez au moins 3 points';

  const built = data?.buildings.status === 'ok' ? data.buildings.data.reduce((s, b) => s + b.areaInParcelM2, 0) : null;
  const terrain = parcel?.contenance ?? data?.computedAreaM2 ?? 0;
  const address = data?.address.status === 'ok' ? data.address.data : null;
  const zoneLabel = data?.zoning.status === 'ok' && data.zoning.data.libelle ? ` · zone ${data.zoning.data.libelle}` : '';
  const title = address?.label ?? (parcel ? `Parcelle ${parcelLabel(parcel)}` : '');

  return (
    <View style={{ flex: 1 }}>
      <Map
        style={{ flex: 1 }}
        mapStyle={BASE_STYLE}
        logo={false}
        compass
        compassPosition={{ top: insets.top + 150, left: 14 }}
        attributionPosition={{ bottom: 8, left: 8 }}
        onPress={(e) => onPress(e.nativeEvent.lngLat)}
        onRegionDidChange={(e) => setZoom(e.nativeEvent.zoom)}
      >
        <Camera ref={camera} initialViewState={{ center: [2.45, 46.6], zoom: 5 }} maxZoom={20} />
        <RasterSource id="plan" tiles={[TILES.plan]} tileSize={256} maxzoom={19} attribution={ATTRIBUTION}>
          <Layer id="plan" type="raster" layout={{ visibility: base === 'plan' ? 'visible' : 'none' }} />
        </RasterSource>
        <RasterSource id="ortho" tiles={[TILES.ortho]} tileSize={256} maxzoom={19} attribution={ATTRIBUTION}>
          <Layer id="ortho" type="raster" layout={{ visibility: base === 'ortho' ? 'visible' : 'none' }} />
        </RasterSource>
        <RasterSource id="cadastre" tiles={[TILES.cadastre]} tileSize={256} minzoom={13} maxzoom={19}>
          <Layer id="cadastre" type="raster" layout={{ visibility: cadastre ? 'visible' : 'none' }} />
        </RasterSource>
        <GeoJSONSource id="batiments" data={buildings}>
          <Layer id="batiments-fill" type="fill" paint={{ 'fill-color': colors.built, 'fill-opacity': 0.55 }} />
        </GeoJSONSource>
        <GeoJSONSource id="selection" data={selection}>
          <Layer id="selection-fill" type="fill" paint={{ 'fill-color': colors.accent, 'fill-opacity': 0.35 }} />
          <Layer id="selection-line" type="line" paint={{ 'line-color': colors.primary, 'line-width': 3 }} />
        </GeoJSONSource>
        <GeoJSONSource id="mesure" data={measureGeo}>
          <Layer id="mesure-fill" type="fill" filter={['==', ['geometry-type'], 'Polygon']} paint={{ 'fill-color': colors.blue, 'fill-opacity': 0.18 }} />
          <Layer
            id="mesure-line"
            type="line"
            filter={['==', ['geometry-type'], 'LineString']}
            paint={{ 'line-color': colors.blue, 'line-width': 3, 'line-dasharray': [2, 1.5] }}
          />
          <Layer
            id="mesure-points"
            type="circle"
            filter={['==', ['geometry-type'], 'Point']}
            paint={{ 'circle-radius': 6, 'circle-color': '#FFFFFF', 'circle-stroke-color': colors.blue, 'circle-stroke-width': 3 }}
          />
        </GeoJSONSource>
        <GeoJSONSource id="moi" data={meGeo}>
          <Layer
            id="moi"
            type="circle"
            paint={{ 'circle-radius': 7, 'circle-color': colors.blue, 'circle-stroke-color': '#FFFFFF', 'circle-stroke-width': 3 }}
          />
        </GeoJSONSource>
      </Map>

      {/* Barre de recherche + couches */}
      <View style={[styles.top, { top: insets.top + 10 }]} pointerEvents="box-none">
        <Pressable style={[styles.search, shadow]} onPress={onOpenSearch} accessibilityRole="search" accessibilityLabel="Rechercher une adresse ou une parcelle">
          <Logo />
          <Text style={styles.searchText}>Adresse, commune, parcelle…</Text>
          <View style={styles.searchIcon}>
            <IconSearch />
          </View>
        </Pressable>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingRight: 8 }}>
          <Chip label="Plan" on={base === 'plan'} onPress={() => setBase('plan')} />
          <Chip label="Satellite" on={base === 'ortho'} onPress={() => setBase('ortho')} />
          <Chip label="Cadastre" on={cadastre} onPress={() => setCadastre((v) => !v)} />
        </ScrollView>
      </View>

      {/* Outils */}
      <View style={[styles.tools, shadow, { top: insets.top + 130 }]}>
        <Pressable
          style={[styles.toolBtn, measuring && { backgroundColor: colors.blue }]}
          onPress={() => {
            setMeasuring((m) => !m);
            setPoints([]);
          }}
          accessibilityLabel="Outil de mesure"
          accessibilityState={{ selected: measuring }}
        >
          <IconRuler color={measuring ? '#FFFFFF' : colors.primary} />
        </Pressable>
        <Pressable style={[styles.toolBtn, styles.toolSep]} onPress={locate} accessibilityLabel="Me localiser">
          <IconLocate />
        </Pressable>
      </View>

      {(busy || toast || (!parcel && !measuring && zoom < MIN_PARCEL_ZOOM)) && (
        <View style={[styles.toast, shadow, { top: insets.top + 130 }]} pointerEvents="none">
          {busy ? (
            <Loading label="Recherche de la parcelle…" />
          ) : (
            <Text style={styles.toastText}>{toast ?? 'Recherchez une adresse ou zoomez puis touchez un terrain'}</Text>
          )}
        </View>
      )}

      {measuring ? (
        <View style={[styles.sheet, shadow]}>
          <View style={styles.sheetHead}>
            <Eyebrow color={colors.blue}>OUTIL DE MESURE</Eyebrow>
            <Pressable onPress={() => { setMeasuring(false); setPoints([]); }} hitSlop={10} accessibilityLabel="Fermer la mesure">
              <Text style={{ color: colors.textMuted, fontWeight: '600' }}>Fermer</Text>
            </Pressable>
          </View>
          <View style={styles.segment}>
            {(['distance', 'surface'] as const).map((m) => (
              <Pressable
                key={m}
                onPress={() => setMeasureMode(m)}
                style={[styles.segBtn, measureMode === m && styles.segOn]}
                accessibilityState={{ selected: measureMode === m }}
              >
                <Text style={[styles.segText, measureMode === m && { color: colors.primary }]}>
                  {m === 'distance' ? 'Distance' : 'Surface'}
                </Text>
              </Pressable>
            ))}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
            <Text style={styles.measureValue}>{measureValue}</Text>
            <Text style={{ color: colors.textMuted, fontSize: 13 }}>{measureSub}</Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button variant="secondary" title="Annuler le point" style={{ flex: 1, height: 44 }} onPress={() => setPoints((p) => p.slice(0, -1))} disabled={!points.length} />
            <Button variant="secondary" title="Tout effacer" style={{ flex: 1, height: 44 }} onPress={() => setPoints([])} disabled={!points.length} />
          </View>
          <Text style={{ color: colors.textMuted, fontSize: 13 }}>Touchez la carte pour poser des points.</Text>
        </View>
      ) : parcel ? (
        <View style={[styles.sheet, shadow]}>
          <View style={styles.sheetHead}>
            <View style={{ flex: 1, gap: 4 }}>
              <Eyebrow>PARCELLE {parcelLabel(parcel).toUpperCase()}</Eyebrow>
              <Text style={styles.title} numberOfLines={1}>
                {title}
              </Text>
              <Text style={{ color: colors.textMuted, fontSize: 13 }}>
                {parcel.communeName}
                {zoneLabel}
              </Text>
            </View>
            <Pressable
              style={styles.iconBtn}
              onPress={() => toggle(parcel, title, parcel.communeName)}
              accessibilityLabel={isFavorite(parcel.idu) ? 'Retirer des favoris' : 'Ajouter aux favoris'}
            >
              <IconStar filled={isFavorite(parcel.idu)} />
            </Pressable>
            <Pressable style={styles.iconBtn} onPress={() => onSelectParcel(null)} accessibilityLabel="Fermer">
              <IconClose />
            </Pressable>
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Kpi label="Terrain" value={formatM2(terrain)} />
            <Kpi label="Bâti" value={built === null ? '…' : formatM2(built)} tone="built" />
            <Kpi label="Libre" value={built === null ? '…' : formatM2(Math.max(0, terrain - built))} tone="green" />
          </View>
          <Button title="Voir le potentiel et la fiche" onPress={onOpenFiche} />
        </View>
      ) : null}
    </View>
  );
}

function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      style={[styles.chip, on ? { backgroundColor: colors.primary, borderColor: colors.primary } : null]}
    >
      <Text style={[styles.chipText, on && { color: '#FFFFFF' }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  top: { position: 'absolute', left: 14, right: 14, gap: 10 },
  search: {
    height: 54,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingLeft: 10,
    paddingRight: 8,
  },
  searchText: { flex: 1, color: colors.textMuted, fontSize: 15 },
  searchIcon: { width: 38, height: 38, borderRadius: 10, backgroundColor: '#F1F5F3', alignItems: 'center', justifyContent: 'center' },
  chip: {
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: colors.borderStrong,
    justifyContent: 'center',
  },
  chipText: { fontSize: 14, fontWeight: '600', color: colors.text },
  tools: { position: 'absolute', right: 14, backgroundColor: '#FFFFFF', borderRadius: 14, overflow: 'hidden' },
  toolBtn: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF' },
  toolSep: { borderTopWidth: 1, borderTopColor: '#EDF1EF' },
  toast: {
    position: 'absolute',
    left: 14,
    right: 76,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  toastText: { color: colors.text, fontSize: 14 },
  sheet: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 16,
    gap: 14,
  },
  sheetHead: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 },
  title: { fontSize: 20, fontWeight: '700', color: colors.text, letterSpacing: -0.2 },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segment: { flexDirection: 'row', backgroundColor: '#F1F5F3', borderRadius: 12, padding: 4, gap: 4 },
  segBtn: { flex: 1, height: 38, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: '#FFFFFF' },
  segText: { fontSize: 14, fontWeight: '600', color: colors.textMuted },
  measureValue: { fontSize: 34, fontWeight: '800', color: colors.text, fontVariant: ['tabular-nums'] },
});
