import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../components/Texte';
import { Camera, GeoJSONSource, Layer, Map, RasterSource, type CameraRef } from '@maplibre/maplibre-react-native';
import * as Location from 'expo-location';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { parcelAt, parcelLabel, type Parcel } from '../api/cadastre';
import type { ParcelData } from '../state/useParcelData';
import { useFavorites } from '../state/favorites';
import { useContours } from '../state/useContours';
import { ATTRIBUTION, BASE_STYLE, INONDATION_TILES, LABEL_FONT, TILES } from '../map/tiles';
import {
  contains,
  expand,
  batiments3d,
  potentielParcelles,
  potentielToGeoJSON,
  prixAuM2,
  sizeM,
  zonesPlu,
  zonesToGeoJSON,
  POT_COLORS,
  PRIX_COLORS,
  ZONE_COLORS,
  USAGE_LEGENDE,
  type Bounds,
  type ZonePlu,
} from '../api/calques';
import { bbox, formatM, formatM2, pathLengthM, ringAreaM2, type LngLat } from '../geo/geometry';
import { type Palette, chiffres } from '../theme';
import { useTheme, useThemedStyles } from '../ThemeProvider';
import { Button, Eyebrow, Kpi, Loading } from '../components/ui';
import { PanneauAnnonce, usePanneauAnnonce } from '../components/PanneauAnnonce';
import { ThemeToggle } from '../components/AppearanceControl';
import { IconClose, IconLocate, IconRuler, IconSearch, IconHeart, Logo } from '../components/icons';

export type MapFocus = { key: number; center?: LngLat; zoom?: number; parcel?: Parcel };

type Props = {
  parcel: Parcel | null;
  data: ParcelData | null;
  focus: MapFocus | null;
  measureRequest: number;
  onSelectParcel: (p: Parcel | null) => void;
  onRetourPistes?: () => void;
  onOpenFiche: () => void;
  onOpenSearch: () => void;
  /** Mise en avant de la recherche par annonce ; absente quand la carte n'est pas au premier plan. */
  annonce?: { enCours: boolean; ouvrir: () => void; exemple: () => void };
};

const MIN_PARCEL_ZOOM = 15;

// Calques thématiques : zoom minimal pour les charger (sinon trop de données d'un coup)
type CalqueId = 'bat3d' | 'pot' | 'prix' | 'plu' | 'inond' | 'relief';
const CALQUES: { id: CalqueId; label: string; minZoom: number; hint: string }[] = [
  { id: 'bat3d', label: 'Bâtiments 3D', minZoom: 15.5, hint: 'les bâtiments en 3D' },
  { id: 'pot', label: 'Simulation', minZoom: 16.5, hint: 'le potentiel des parcelles' },
  { id: 'prix', label: 'Prix au m²', minZoom: 14.5, hint: 'les prix de vente' },
  { id: 'plu', label: 'Urbanisme', minZoom: 14, hint: 'le zonage du PLU' },
  { id: 'inond', label: 'Inondation', minZoom: 0, hint: '' },
  { id: 'relief', label: 'Courbes de niveau', minZoom: 15.5, hint: 'les courbes de niveau' },
];
const SWATCHES: Partial<Record<CalqueId, string>> = {
  pot: POT_COLORS['Élevé'], prix: PRIX_COLORS.moyen, plu: ZONE_COLORS.AU, inond: '#7E95DA', relief: '#98623D', bat3d: '#D9A27A',
};
const EMPTY: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] };
type Loaded = { box: Bounds; fills: GeoJSON.FeatureCollection; labels: GeoJSON.FeatureCollection };

export function MapScreen({ parcel, data, focus, measureRequest, onSelectParcel, onRetourPistes, onOpenFiche, onOpenSearch, annonce }: Props) {
  const { colors, shadow, mode } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const camera = useRef<CameraRef>(null);
  const panneau = usePanneauAnnonce();
  const [hauteurPanneau, setHauteurPanneau] = useState(0);
  const [base, setBase] = useState<'plan' | 'ortho'>('plan');
  const [cadastre, setCadastre] = useState(true);
  const [showLayers, setShowLayers] = useState(false);
  const tapRequest = useRef(0);

  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [me, setMe] = useState<LngLat | null>(null);
  const [measuring, setMeasuring] = useState(false);
  const [measureMode, setMeasureMode] = useState<'distance' | 'surface'>('distance');
  const [points, setPoints] = useState<LngLat[]>([]);
  const { isFavorite, toggle } = useFavorites();
  const [on, setOn] = useState<Record<CalqueId, boolean>>({ bat3d: false, pot: false, prix: false, plu: false, inond: false, relief: false });
  const [view, setView] = useState<{ bounds: Bounds; zoom: number } | null>(null);
  const contours = useContours(on.relief, view);
  const [plu, setPlu] = useState<(Loaded & { zones: ZonePlu[] }) | null>(null);
  const [pot, setPot] = useState<Loaded | null>(null);
  const [prix, setPrix] = useState<Loaded | null>(null);
  const [bat3d, setBat3d] = useState<Loaded | null>(null);
  const zoom = view?.zoom ?? 5;
  const [loadingCalques, setLoadingCalques] = useState<Set<symbol>>(() => new Set());
  const centerRef = useRef<LngLat>([2.45, 46.6]);
  // Lire le cache au départ des requêtes. La réponse d’un calque ne doit
  // pas relancer les autres requêtes encore en cours.
  const readLayers = useEffectEvent(() => ({ plu, pot, prix, bat3d }));

  // Charge les calques actifs pour la zone visible (avec une marge), après un court délai.
  useEffect(() => {
    if (!view) return;
    const { bounds, zoom: z } = view;
    const controller = new AbortController();
    const { signal } = controller;
    let cancelled = false;
    const run = async (id: CalqueId, loaded: Loaded | null, load: (box: Bounds) => Promise<void>) => {
      const c = CALQUES.find((x) => x.id === id)!;
      if (!on[id] || z < c.minZoom || contains(loaded?.box ?? null, bounds)) return;
      const box = expand(bounds);
      const token = Symbol(id);
      setLoadingCalques(previous => new Set(previous).add(token));
      try {
        await load(box);
      } catch {
        if (!cancelled) setToast(`${c.label} : données injoignables pour le moment`);
      } finally {
        setLoadingCalques(previous => {
          const next = new Set(previous);
          next.delete(token);
          return next;
        });
      }
    };
    const t = setTimeout(() => {
      const { plu, pot, prix, bat3d } = readLayers();
      let pendingZones: Promise<ZonePlu[]> | null = null;
      run('plu', plu, async (box) => {
        const [w, h] = sizeM(box);
        if (w * h > 16e6) return; // au-delà de ~4 × 4 km, trop lourd
        pendingZones = zonesPlu(box, signal);
        const zones = await pendingZones;
        if (!cancelled) setPlu({ box, zones, ...zonesToGeoJSON(zones) });
      });
      run('bat3d', bat3d, async (box) => {
        const [w, h] = sizeM(box);
        if (w * h > 6e6) return; // ~2,5 × 2,5 km au plus
        const fc = await batiments3d(box, signal);
        if (!cancelled) setBat3d({ box, fills: fc, labels: EMPTY });
      });
      run('prix', prix, async (box) => {
        const fc = await prixAuM2(box);
        if (!cancelled) setPrix({ box, fills: EMPTY, labels: fc });
      });
      run('pot', pot, async (box) => {
        const known = plu && contains(plu.box, box) ? plu.zones : pendingZones;
        const list = await potentielParcelles(box, known, signal);
        if (!cancelled) setPot({ box, ...potentielToGeoJSON(list) });
      });
    }, 450);
    return () => {
      cancelled = true;
      controller.abort();
      clearTimeout(t);
    };
  }, [view, on]);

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
  }, [focus]);

  const [handledMeasure, setHandledMeasure] = useState(0);
  if (handledMeasure !== measureRequest) {
    setHandledMeasure(measureRequest);
    setMeasuring(true);
    setMeasureMode('distance');
    setPoints([]);
  }

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  const onPress = async (lngLat: LngLat) => {
    const request = ++tapRequest.current;
    if (measuring) {
      setBusy(false);
      setPoints((p) => [...p, lngLat]);
      return;
    }
    if (zoom < MIN_PARCEL_ZOOM) {
      setBusy(false);
      setToast('Zoomez davantage pour sélectionner une parcelle');
      return;
    }
    setBusy(true);
    try {
      const p = await parcelAt(lngLat);
      if (request !== tapRequest.current) return;
      if (p) onSelectParcel(p);
      else {
        onSelectParcel(null);
        setToast('Aucune parcelle cadastrée à cet endroit');
      }
    } catch {
      if (request === tapRequest.current) setToast('Cadastre injoignable. Vérifiez la connexion.');
    } finally {
      if (request === tapRequest.current) setBusy(false);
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

  const buildingData = data?.buildings;
  const buildings = useMemo<GeoJSON.FeatureCollection>(
    () => ({
      type: 'FeatureCollection',
      features:
        buildingData?.status === 'ok'
          ? buildingData.data.map((b) => ({ type: 'Feature', properties: {}, geometry: b.geometry }))
          : [],
    }),
    [buildingData],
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
  const panneauVisible = !!annonce && panneau.ouvert !== null && !parcel && !measuring && !showLayers;
  const basCarte = panneauVisible ? hauteurPanneau : 0;
  const title = address?.label ?? (parcel ? `Parcelle ${parcelLabel(parcel)}` : '');

  const tooFar = CALQUES.filter((c) => on[c.id] && zoom < c.minZoom);
  const calqueHint = tooFar.length ? `Zoomez pour voir ${tooFar.map((c) => c.hint).join(' et ')}` : null;
  const legend: { title: string; items: [string, string][] }[] = [];
  if (on.bat3d) legend.push({ title: 'Bâtiments en 3D (hauteurs IGN), deux doigts pour incliner', items: USAGE_LEGENDE });
  if (on.pot) legend.push({ title: 'Emprise simulée', items: [[POT_COLORS['Élevé'], 'Élevé'], [POT_COLORS.Moyen, 'Moyen'], [POT_COLORS.Faible, 'Faible'], [POT_COLORS.Nul, 'Très faible'], [POT_COLORS['Indéterminé'], 'Non déterminé']] });
  if (on.prix) legend.push({ title: 'Ventes DVF, prix au m² vs médiane du secteur', items: [[PRIX_COLORS.bas, 'Sous'], [PRIX_COLORS.moyen, 'Proche'], [PRIX_COLORS.haut, 'Au-dessus']] });
  if (on.plu) legend.push({ title: 'Zonage PLU', items: [[ZONE_COLORS.U, 'Urbaine'], [ZONE_COLORS.AU, 'À urbaniser'], [ZONE_COLORS.A, 'Agricole'], [ZONE_COLORS.N, 'Naturelle']] });
  if (on.relief) legend.push({ title: contours.phase === 'loading' ? 'Relief IGN : chargement…' : contours.phase === 'error' ? 'Relief indisponible' : contours.phase === 'zoom' ? 'Zoomez pour voir le relief' : contours.result && contours.result.measured < 3 ? 'Relief non couvert' : contours.result ? `Courbes estimées tous les ${contours.result.intervalM} m${contours.result.partial ? ' · données partielles' : ''}${!contours.result.lines.features.length ? ' · aucune courbe à cet intervalle' : ''}` : 'Courbes de niveau estimées', items: [['#98623D', 'RGE ALTI · interpolation']] });
  if (on.inond) legend.push({ title: 'Zones inondables (Géorisques)', items: [['#7E95DA', 'Zone inondable connue']] });

  return (
    <View style={{ flex: 1 }}>
      <Map
        style={{ flex: 1 }}
        mapStyle={BASE_STYLE}
        logo={false}
        compass
        compassPosition={{ top: insets.top + 145, left: 14 }}
        attributionPosition={{ bottom: basCarte + 8, left: 8 }}
        onPress={(e) => onPress(e.nativeEvent.lngLat)}
        onRegionDidChange={(e) => {
          if (e.nativeEvent.userInteraction) panneau.effacer();
          const bounds = e.nativeEvent.bounds as Bounds;
          const nextZoom = e.nativeEvent.zoom;
          setView(prev => prev && prev.zoom === nextZoom && bounds.every((v,i) => v === prev.bounds[i])
            ? prev : { bounds, zoom: nextZoom });
          centerRef.current = e.nativeEvent.center as LngLat;
        }}
      >
        <Camera ref={camera} initialViewState={{ center: [2.45, 46.6], zoom: 5 }} maxZoom={20} />
        <RasterSource id="plan" tiles={[TILES.plan]} tileSize={256} maxzoom={19} attribution={ATTRIBUTION}>
          <Layer id="plan" type="raster" layout={{ visibility: base === 'plan' ? 'visible' : 'none' }}
            paint={{ 'raster-brightness-max': mode === 'dark' ? 0.74 : 1, 'raster-saturation': mode === 'dark' ? -0.5 : 0 }} />
        </RasterSource>
        <RasterSource id="ortho" tiles={[TILES.ortho]} tileSize={256} maxzoom={19} attribution={ATTRIBUTION}>
          <Layer id="ortho" type="raster" layout={{ visibility: base === 'ortho' ? 'visible' : 'none' }} />
        </RasterSource>
        <RasterSource id="inondation" tiles={[INONDATION_TILES]} tileSize={256} minzoom={10} maxzoom={18} attribution="Géorisques">
          <Layer
            id="inondation"
            type="raster"
            layout={{ visibility: on.inond ? 'visible' : 'none' }}
            paint={{ 'raster-opacity': 0.75, 'raster-hue-rotate': 70, 'raster-saturation': 0.4 }}
          />
        </RasterSource>
        <GeoJSONSource id="plu" data={on.plu && plu ? plu.fills : EMPTY}>
          <Layer id="plu-fill" type="fill" paint={{ 'fill-color': ['get', 'color'], 'fill-opacity': 0.22 }} />
          <Layer id="plu-line" type="line" paint={{ 'line-color': ['get', 'color'], 'line-width': 1.6, 'line-opacity': 0.9 }} />
        </GeoJSONSource>
        <RasterSource id="cadastre" tiles={[TILES.cadastre]} tileSize={256} minzoom={13} maxzoom={19}>
          <Layer id="cadastre" type="raster" layout={{ visibility: cadastre ? 'visible' : 'none' }} />
        </RasterSource>
        <GeoJSONSource id="courbes-relief" data={contours.result?.lines ?? EMPTY}>
          <Layer id="courbes-relief-trait" type="line" paint={{ 'line-color': '#98623D', 'line-width': 1.4, 'line-opacity': 0.9 }} />
          <Layer id="courbes-relief-altitude" type="symbol" minzoom={16.5}
            layout={{ 'text-field': ['get', 'label'], 'text-font': LABEL_FONT, 'text-size': 11, 'symbol-placement': 'line' }}
            paint={{ 'text-color': '#784B2A', 'text-halo-color': '#FFFFFF', 'text-halo-width': 1.5 }} />
        </GeoJSONSource>
        <GeoJSONSource id="potentiel" data={on.pot && pot ? pot.fills : EMPTY}>
          <Layer id="pot-fill" type="fill" filter={['==', ['get', 'nul'], 0]} paint={{ 'fill-color': ['get', 'color'], 'fill-opacity': 0.62 }} />
          <Layer id="pot-line" type="line" paint={{ 'line-color': '#1D2B64', 'line-width': 1.2 }} />
        </GeoJSONSource>
        <GeoJSONSource id="batiments" data={on.bat3d ? EMPTY : buildings}>
          <Layer id="batiments-fill" type="fill" paint={{ 'fill-color': colors.built, 'fill-opacity': 0.9, 'fill-outline-color': colors.builtLine }} />
        </GeoJSONSource>
        <GeoJSONSource id="selection" data={selection}>
          <Layer id="selection-fill" type="fill" paint={{ 'fill-color': colors.selectionFill, 'fill-opacity': 0.45 }} />
          <Layer id="selection-line" type="line" paint={{ 'line-color': colors.selection, 'line-width': 4.5 }} />
        </GeoJSONSource>
        <GeoJSONSource id="bat3d" data={on.bat3d && bat3d ? bat3d.fills : EMPTY}>
          <Layer
            id="bat3d"
            type="fill-extrusion"
            paint={{
              'fill-extrusion-color': ['get', 'color'],
              'fill-extrusion-height': ['get', 'h'],
              'fill-extrusion-base': 0,
              'fill-extrusion-opacity': 0.88,
            }}
          />
        </GeoJSONSource>
        <GeoJSONSource id="plu-labels" data={on.plu && plu ? plu.labels : EMPTY}>
          <Layer
            id="plu-label"
            type="symbol"
            minzoom={14.5}
            layout={{ 'text-field': ['get', 'label'], 'text-font': LABEL_FONT, 'text-size': 13, 'text-allow-overlap': false }}
            paint={{ 'text-color': ['get', 'color'], 'text-halo-color': '#FFFFFF', 'text-halo-width': 2 }}
          />
        </GeoJSONSource>
        <GeoJSONSource id="pot-labels" data={on.pot && pot ? pot.labels : EMPTY}>
          <Layer
            id="pot-label"
            type="symbol"
            minzoom={17}
            layout={{ 'text-field': ['get', 'label'], 'text-font': LABEL_FONT, 'text-size': 12 }}
            paint={{ 'text-color': '#1D2B64', 'text-halo-color': '#FFFFFF', 'text-halo-width': 2 }}
          />
        </GeoJSONSource>
        <GeoJSONSource id="prix" data={on.prix && prix ? prix.labels : EMPTY}>
          <Layer
            id="prix-point"
            type="circle"
            paint={{ 'circle-radius': 6, 'circle-color': ['get', 'color'], 'circle-stroke-color': '#FFFFFF', 'circle-stroke-width': 2 }}
          />
          <Layer
            id="prix-label"
            type="symbol"
            minzoom={15.5}
            layout={{
              'text-field': ['format', ['get', 'label'], {}, '\n', {}, ['get', 'detail'], { 'font-scale': 0.8 }],
              'text-font': LABEL_FONT,
              'text-size': 12,
              'text-offset': [0, 1.4],
              'text-anchor': 'top',
              'symbol-sort-key': ['-', 0, ['get', 'prix']],
            }}
            paint={{ 'text-color': ['get', 'color'], 'text-halo-color': '#FFFFFF', 'text-halo-width': 2 }}
          />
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
        <View style={[styles.search, shadow]}>
          <Pressable style={styles.searchZone} onPress={onOpenSearch} accessibilityRole="search" accessibilityLabel="Rechercher une adresse ou une parcelle">
            <Logo size={32}/>
            <Text style={styles.searchText} numberOfLines={1}>Adresse, parcelle…</Text>
            <IconSearch size={22} />
          </Pressable>
          <ThemeToggle />
        </View>
        <View style={styles.layerRow}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingRight: 4 }} style={{ flex: 1 }}>
          <Chip label="Plan" on={base === 'plan'} onPress={() => setBase('plan')} />
          <Chip label="Satellite" on={base === 'ortho'} onPress={() => setBase('ortho')} />
          <Chip label="Cadastre" on={cadastre} onPress={() => setCadastre((v) => !v)} />
          </ScrollView>
          <Pressable onPress={() => setShowLayers(v => !v)} accessibilityRole="button" accessibilityState={{ expanded: showLayers }} style={[styles.chip, { backgroundColor: colors.primary, borderColor: colors.primary }]}>
            <Text style={[styles.chipText, { color: colors.onPrimary }]}>Calques {showLayers ? '−' : '+'}{Object.values(on).filter(Boolean).length ? ` (${Object.values(on).filter(Boolean).length})` : ''}</Text>
          </Pressable>
        </View>
        {showLayers && <View style={styles.layerPanel}>
          <Text style={styles.layerTitle}>Afficher sur la carte</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {CALQUES.map((c) => (
            <Chip
              key={c.id}
              label={c.label}
              swatch={SWATCHES[c.id]}
              on={on[c.id]}
              onPress={() => {
                const next = !on[c.id];
                if (next) panneau.effacer();
                setOn((o) => ({ ...o, [c.id]: next }));
                // La 3D incline la carte ; on la remet à plat en la coupant
                if (c.id === 'bat3d') {
                  try {
                    camera.current?.easeTo({ center: centerRef.current, pitch: next ? 55 : 0, ...(next && zoom < 16.5 ? { zoom: 16.5 } : {}), duration: 800 });
                  } catch {
                    // carte pas prête
                  }
                }
              }}
            />
          ))}
          </View>
        </View>}
      </View>

      {/* Outils */}
      {!showLayers && <View style={[styles.tools, shadow, { top: insets.top + 128 }]}>
        <Pressable
          style={[styles.toolBtn, measuring && { backgroundColor: colors.blue }]}
          onPress={() => {
            setMeasuring((m) => !m);
            setPoints([]);
          }}
          accessibilityLabel="Outil de mesure"
          accessibilityState={{ selected: measuring }}
        >
          <IconRuler color={measuring ? (mode === 'dark' ? colors.bg : colors.onPhoto) : colors.primary} />
        </Pressable>
        <Pressable style={[styles.toolBtn, styles.toolSep]} onPress={locate} accessibilityLabel="Me localiser">
          <IconLocate />
        </Pressable>
      </View>}

      {!showLayers && (busy || toast || calqueHint || (!parcel && !measuring && zoom < MIN_PARCEL_ZOOM)) && (
        <View style={[styles.toast, shadow, { top: insets.top + 128 }]} pointerEvents="none">
          {busy ? (
            <Loading label="Recherche de la parcelle…" />
          ) : (
            <Text style={styles.toastText}>{toast ?? calqueHint ?? 'Recherchez une adresse ou zoomez puis touchez un terrain'}</Text>
          )}
        </View>
      )}

      {!measuring && !parcel && legend.length > 0 && (
        <View style={[styles.legend, shadow, { bottom: basCarte + 30 }]} pointerEvents="none">
          {loadingCalques.size > 0 && <Loading label="Chargement des calques…" />}
          {legend.map((g) => (
            <View key={g.title} style={{ gap: 4 }}>
              <Text style={styles.legendTitle}>{g.title}</Text>
              <View style={styles.legendRow}>
                {g.items.map(([color, label]) => (
                  <View key={label} style={styles.legendItem}>
                    <View style={[styles.swatch, { backgroundColor: color }]} />
                    <Text style={styles.legendText}>{label}</Text>
                  </View>
                ))}
              </View>
            </View>
          ))}
        </View>
      )}

      {measuring ? (
        <View style={[styles.sheet, shadow]}>
          <View style={styles.sheetHead}>
            <Eyebrow color={colors.blue}>Outil de mesure</Eyebrow>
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
                <Text style={[styles.segText, measureMode === m && { color: colors.onPrimary }]}>
                  {m === 'distance' ? 'Distance' : 'Surface'}
                </Text>
              </Pressable>
            ))}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
            <Text style={styles.measureValue}>{measureValue}</Text>
            <Text style={{ color: colors.textMuted, fontSize: 15 }}>{measureSub}</Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button variant="secondary" title="Annuler le point" style={{ flex: 1, height: 44 }} onPress={() => setPoints((p) => p.slice(0, -1))} disabled={!points.length} />
            <Button variant="secondary" title="Tout effacer" style={{ flex: 1, height: 44 }} onPress={() => setPoints([])} disabled={!points.length} />
          </View>
          <Text style={{ color: colors.textMuted, fontSize: 15 }}>Touchez la carte pour poser des points.</Text>
          <Text style={styles.attribution}>{ATTRIBUTION}</Text>
        </View>
      ) : parcel ? (
        <View style={[styles.sheet, shadow]}>
          <View style={styles.sheetHead}>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={styles.title} numberOfLines={1}>Parcelle {parcelLabel(parcel)}</Text>
              {title !== parcel.communeName && title !== `Parcelle ${parcelLabel(parcel)}` && <Text style={{color:colors.textMuted,fontSize:15}} numberOfLines={1}>{title}</Text>}
              <Text style={{ color: colors.textMuted, fontSize: 15 }}>
                {parcel.communeName}
                {zoneLabel}
              </Text>
            </View>
            <Pressable
              style={styles.iconBtn}
              onPress={() => toggle(parcel, title, parcel.communeName)}
              accessibilityLabel={isFavorite(parcel.idu) ? 'Retirer des favoris' : 'Ajouter aux favoris'}
            >
              <IconHeart filled={isFavorite(parcel.idu)} />
            </Pressable>
            <Pressable style={styles.iconBtn} onPress={() => onSelectParcel(null)} accessibilityLabel="Fermer">
              <IconClose />
            </Pressable>
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Kpi label="Terrain" value={terrain > 0 ? formatM2(terrain) : "Non renseigné"} />
            <Kpi label="Bâti" value={built === null ? '…' : formatM2(built)} tone="built" />
            <Kpi label="Libre" value={built === null ? '…' : formatM2(Math.max(0, terrain - built))} tone="green" />
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {onRetourPistes && <Button title="Revenir aux pistes" variant="secondary" style={{ flex: 1 }} onPress={onRetourPistes} />}
            <Button title="Voir la fiche" style={{ flex: 1 }} onPress={onOpenFiche} />
          </View>
          <Text style={styles.attribution}>{ATTRIBUTION}</Text>
        </View>
      ) : panneauVisible ? (
        <PanneauAnnonce
          ouvert={!!panneau.ouvert}
          enCours={annonce.enCours}
          onBasculer={panneau.basculer}
          onAnnonce={() => { panneau.utiliser(); annonce.ouvrir(); }}
          onExemple={annonce.exemple}
          onLayout={(e) => setHauteurPanneau(Math.round(e.nativeEvent.layout.height))}
        />
      ) : null}
    </View>
  );
}

// Le carré du calque porte sa couleur sur la carte : le bouton sert aussi de légende.
function Chip({ label, on, onPress, swatch }: { label: string; on: boolean; onPress: () => void; swatch?: string }) {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      style={[styles.chip, on ? { borderColor: colors.borderStrong } : null]}
    >
      <View style={{ width: 16, height: 16, borderWidth: 1.5, borderColor: colors.borderStrong, backgroundColor: on ? swatch ?? colors.primary : 'transparent' }} />
      <Text style={[styles.chipText, on && { fontWeight: '700' }]}>{label}</Text>
    </Pressable>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  top: { position: 'absolute', left: 14, right: 14, gap: 8 },
  attribution: {color:colors.textMuted,fontSize:13,textAlign:'center'},
  search: {
    height: 52,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingLeft: 10,
    paddingRight: 4,
  },
  searchZone: { flex: 1, minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10 },
  searchText: { flex: 1, color: colors.textMuted, fontSize: 17 },
  layerRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  layerPanel: { backgroundColor: colors.surface, borderRadius: 8, padding: 12, gap: 10, borderColor: colors.borderStrong, borderWidth: 2 },
  layerTitle: { color: colors.text, fontSize: 14, fontWeight: '700' },
  chip: {
    minHeight: 44,
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderRadius: 8,
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderColor: colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  chipText: { fontSize: 16, fontWeight: '600', color: colors.text },
  tools: { position: 'absolute', right: 14, backgroundColor: colors.surface, borderRadius: 8, borderWidth: 2, borderColor: colors.borderStrong, overflow: 'hidden' },
  toolBtn: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  toolSep: { borderTopWidth: 1, borderTopColor: colors.border },
  toast: {
    position: 'absolute',
    left: 14,
    right: 76,
    backgroundColor: colors.surface,
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  toastText: { color: colors.text, fontSize: 14 },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.surface,
    borderTopWidth: 2, borderColor: colors.borderStrong,
    padding: 16,
    // Le bouton Annonce dépasse un peu sur le bas de la carte.
    paddingBottom: 26,
    gap: 12,
  },
  sheetHead: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 },
  title: { fontSize: 22, fontWeight: '800', color: colors.text, letterSpacing: -0.2 },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segment: { flexDirection: 'row', backgroundColor: colors.surfaceAlt, borderRadius: 8, padding: 4, gap: 4 },
  segBtn: { flex: 1, height: 44, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: colors.primary },
  segText: { fontSize: 14, fontWeight: '600', color: colors.textMuted },
  legend: { position: 'absolute', left: 12, right: 12, bottom: 30, backgroundColor: colors.surface, borderRadius: 8, padding: 12, gap: 8 },
  legendTitle: { fontSize: 15, fontWeight: '700', color: colors.textSoft },
  legendRow: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 4 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  swatch: { width: 12, height: 12, borderRadius: 3 },
  legendText: { fontSize: 15, color: colors.text },
  measureValue: { fontFamily: chiffres, fontSize: 46, fontWeight: '800', color: colors.text },
});
