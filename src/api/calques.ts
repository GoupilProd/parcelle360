// Données des calques de la carte, chargées pour la zone visible :
// zonage du PLU, potentiel des parcelles, prix de vente au m².
import { intersect } from '@turf/intersect';
import { feature, featureCollection } from '@turf/helpers';
import { getJson, qs } from './http';
import { ventesAutour, type TypeBien } from './ventes';
import { zoningForGeometry, type ZoneType } from './urbanisme';
import { computePotentiel, defaultCes, type Potentiel } from '../geo/potentiel';
import { geometryAreaM2, pointOnSurface, polygonsOf, type LngLat } from '../geo/geometry';

export type Bounds = [west: number, south: number, east: number, north: number];

/** Agrandit une emprise (facteur 1.5 = 25 % de marge de chaque côté), pour ne pas recharger à chaque petit déplacement. */
export function expand(b: Bounds, factor = 1.5): Bounds {
  const [w, s, e, n] = b;
  const dx = ((e - w) * (factor - 1)) / 2;
  const dy = ((n - s) * (factor - 1)) / 2;
  return [w - dx, s - dy, e + dx, n + dy];
}

export function contains(outer: Bounds | null, inner: Bounds): boolean {
  return !!outer && inner[0] >= outer[0] && inner[1] >= outer[1] && inner[2] <= outer[2] && inner[3] <= outer[3];
}

/** Largeur et hauteur d'une emprise, en mètres. */
export function sizeM(b: Bounds): [number, number] {
  const lat = (b[1] + b[3]) / 2;
  return [(b[2] - b[0]) * 111320 * Math.cos((lat * Math.PI) / 180), (b[3] - b[1]) * 110540];
}

function bboxPolygon(b: Bounds): string {
  const [w, s, e, n] = b.map((v) => Math.round(v * 1e6) / 1e6);
  return JSON.stringify({ type: 'Polygon', coordinates: [[[w, s], [e, s], [e, n], [w, n], [w, s]]] });
}

function zoneType(t: string | undefined): ZoneType {
  const v = (t ?? '').toUpperCase();
  if (v === 'AUTRE') return 'autre';
  if (v.startsWith('AU')) return 'AU';
  if (v.startsWith('U')) return 'U';
  if (v.startsWith('A')) return 'A';
  if (v.startsWith('N')) return 'N';
  return 'autre';
}

// ---------- Zonage du PLU ----------

export type ZonePlu = { libelle: string; type: ZoneType; partition?: string; geometry: GeoJSON.Polygon | GeoJSON.MultiPolygon };

export async function zonesPlu(b: Bounds, signal?: AbortSignal): Promise<ZonePlu[]> {
  const data = await getJson<{ features: { geometry: GeoJSON.Geometry | null; properties: Record<string, any> }[] }>(
    `https://apicarto.ign.fr/api/gpu/zone-urba?${qs({ geom: bboxPolygon(b) })}`,
    25000, signal,
  );
  const out: ZonePlu[] = [];
  for (const f of data.features ?? []) {
    const g = f.geometry;
    if (!g || (g.type !== 'Polygon' && g.type !== 'MultiPolygon')) continue;
    out.push({ libelle: String(f.properties?.libelle ?? ''), type: zoneType(f.properties?.typezone), partition: f.properties?.partition, geometry: g });
  }
  return out;
}

export const ZONE_COLORS: Record<ZoneType, string> = {
  U: '#C0392B',
  AU: '#E67E22',
  A: '#C9A227',
  N: '#2E8B57',
  autre: '#7F8C8D',
};

function pointInRing(p: LngLat, ring: GeoJSON.Position[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function pointInGeometry(p: LngLat, g: GeoJSON.Geometry): boolean {
  return polygonsOf(g).some((poly) => pointInRing(p, poly[0]) && !poly.slice(1).some((hole) => pointInRing(p, hole)));
}

export function zonesToGeoJSON(zones: ZonePlu[]): { fills: GeoJSON.FeatureCollection; labels: GeoJSON.FeatureCollection } {
  const fills: GeoJSON.Feature[] = [];
  const labels: GeoJSON.Feature[] = [];
  for (const z of zones) {
    const color = ZONE_COLORS[z.type];
    fills.push({ type: 'Feature', properties: { color }, geometry: z.geometry });
    const p = pointOnSurface(z.geometry);
    if (p && z.libelle) labels.push({ type: 'Feature', properties: { label: z.libelle, color }, geometry: { type: 'Point', coordinates: p } });
  }
  return { fills: { type: 'FeatureCollection', features: fills }, labels: { type: 'FeatureCollection', features: labels } };
}

// ---------- Potentiel des parcelles ----------

type Shape = { geometry: GeoJSON.Polygon | GeoJSON.MultiPolygon; box: Bounds };

function boxOf(g: GeoJSON.Geometry): Bounds {
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
  for (const poly of polygonsOf(g)) for (const [x, y] of poly[0]) {
    if (x < w) w = x;
    if (x > e) e = x;
    if (y < s) s = y;
    if (y > n) n = y;
  }
  return [w, s, e, n];
}

const overlaps = (a: Bounds, b: Bounds) => a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3];

async function parcelsIn(b: Bounds, signal?: AbortSignal) {
  const data = await getJson<{ features: { geometry: GeoJSON.Geometry | null; properties: Record<string, any> }[] }>(
    `https://apicarto.ign.fr/api/cadastre/parcelle?${qs({ geom: bboxPolygon(b), _limit: 1000 })}`,
    25000, signal,
  );
  return (data.features ?? []).filter(
    (f): f is { geometry: GeoJSON.Polygon | GeoJSON.MultiPolygon; properties: Record<string, any> } =>
      !!f.geometry && (f.geometry.type === 'Polygon' || f.geometry.type === 'MultiPolygon'),
  );
}

// Le service WFS renvoie parfois latitude puis longitude : on remet dans l'ordre.
export function fixAxis(g: GeoJSON.Geometry): GeoJSON.Geometry {
  const first = polygonsOf(g)[0]?.[0]?.[0];
  if (!first || !(first[0] > 40 && first[0] < 52 && first[1] > -6 && first[1] < 10)) return g;
  const swap = (rings: GeoJSON.Position[][]) => rings.map((r) => r.map(([x, y]) => [y, x]));
  return g.type === 'Polygon'
    ? { type: 'Polygon', coordinates: swap(g.coordinates) }
    : { type: 'MultiPolygon', coordinates: polygonsOf(g).map(swap) };
}

// ---------- Bâtiments en 3D ----------

const USAGES: Record<string, string> = {
  Résidentiel: '#D9A27A',
  Commercial: '#7FA7C9',
  'Commercial et services': '#7FA7C9',
  Industriel: '#9A9AA6',
  Agricole: '#B8A56E',
  Religieux: '#C9B6E0',
  Sportif: '#8CC7A1',
  Annexe: '#C8BFB4',
};

/** Bâtiments de la zone visible avec leur hauteur (BD TOPO), prêts pour une extrusion 3D. */
export async function batiments3d(b: Bounds, signal?: AbortSignal): Promise<GeoJSON.FeatureCollection> {
  const [w, s, e, n] = b;
  const data = await getJson<{ features: { geometry: GeoJSON.Geometry | null; properties: Record<string, any> }[] }>(
    `https://data.geopf.fr/wfs/ows?${qs({
      SERVICE: 'WFS',
      VERSION: '2.0.0',
      REQUEST: 'GetFeature',
      TYPENAMES: 'BDTOPO_V3:batiment',
      OUTPUTFORMAT: 'application/json',
      SRSNAME: 'CRS:84',
      BBOX: `${w},${s},${e},${n},CRS:84`,
      COUNT: 4000,
    })}`,
    25000, signal,
  );
  const features: GeoJSON.Feature[] = [];
  for (const f of data.features ?? []) {
    if (!f.geometry) continue;
    const g = fixAxis(f.geometry);
    if (g.type !== 'Polygon' && g.type !== 'MultiPolygon') continue;
    const p = f.properties ?? {};
    const etages = typeof p.nombre_d_etages === 'number' && p.nombre_d_etages > 0 ? p.nombre_d_etages : null;
    // Hauteur mesurée par l'IGN, sinon estimée par le nombre d'étages, sinon 6 m par défaut
    const h = typeof p.hauteur === 'number' && p.hauteur > 0 ? p.hauteur : etages ? etages * 3 + 2 : 6;
    const usage = typeof p.usage_1 === 'string' ? p.usage_1 : '';
    features.push({ type: 'Feature', properties: { h: Math.min(h, 200), color: USAGES[usage] ?? '#D9C3AE' }, geometry: g });
  }
  return { type: 'FeatureCollection', features };
}

export const USAGE_LEGENDE: [string, string][] = [
  [USAGES['Résidentiel'], 'Logement'],
  [USAGES['Commercial'], 'Commerce, services'],
  [USAGES['Industriel'], 'Industrie'],
  ['#D9C3AE', 'Autre'],
];

async function buildingsIn(b: Bounds, signal?: AbortSignal): Promise<Shape[]> {
  const [w, s, e, n] = b;
  const data = await getJson<{ features: { geometry: GeoJSON.Geometry | null }[] }>(
    `https://data.geopf.fr/wfs/ows?${qs({
      SERVICE: 'WFS',
      VERSION: '2.0.0',
      REQUEST: 'GetFeature',
      TYPENAMES: 'BDTOPO_V3:batiment',
      OUTPUTFORMAT: 'application/json',
      SRSNAME: 'CRS:84',
      BBOX: `${w},${s},${e},${n},CRS:84`,
      COUNT: 3000,
    })}`,
    25000, signal,
  );
  const out: Shape[] = [];
  for (const f of data.features ?? []) {
    if (!f.geometry) continue;
    const g = fixAxis(f.geometry);
    if (g.type !== 'Polygon' && g.type !== 'MultiPolygon') continue;
    out.push({ geometry: g, box: boxOf(g) });
  }
  return out;
}

export type ParcellePotentiel = {
  idu: string;
  geometry: GeoJSON.Polygon | GeoJSON.MultiPolygon;
  label: LngLat | null;
  pot: Potentiel;
};

export async function potentielParcelles(b: Bounds, zones: ZonePlu[] | Promise<ZonePlu[]> | null, signal?: AbortSignal): Promise<ParcellePotentiel[]> {
  const [parcels, buildings, zs] = await Promise.all([
    parcelsIn(b, signal),
    buildingsIn(b, signal),
    (zones ? Promise.resolve(zones) : zonesPlu(b, signal)).catch(() => [] as ZonePlu[]),
  ]);
  const zoneFeatures = zs.map(z => ({ geometry: z.geometry, bounds: boxOf(z.geometry), properties: { libelle: z.libelle, typezone: z.type, partition: z.partition } }));
  const out: ParcellePotentiel[] = [];
  for (const p of parcels) {
    const box = boxOf(p.geometry);
    const pf = feature(p.geometry);
    let bati = 0;
    for (const bld of buildings) {
      if (!overlaps(box, bld.box)) continue;
      try {
        const inter = intersect(featureCollection([pf, feature(bld.geometry)]));
        if (inter) bati += geometryAreaM2(inter.geometry);
      } catch {
        // géométrie invalide : on l'ignore
      }
    }
    const props = p.properties ?? {};
    const terrain = Number(props.contenance) || geometryAreaM2(p.geometry);
    const label = pointOnSurface(p.geometry);
    let zoning = null;
    try { zoning = zoningForGeometry(p.geometry, zoneFeatures, ''); } catch { /* géométrie non exploitable */ }
    out.push({
      idu: String(props.idu ?? out.length),
      geometry: p.geometry,
      label,
      pot: computePotentiel(terrain, bati, defaultCes(zoning), zoning),
    });
  }
  return out;
}

export const POT_COLORS: Record<Potentiel['level'], string> = {
  Élevé: '#1F9D6A',
  Moyen: '#7CC4A4',
  Faible: '#E9C46A',
  Nul: '#B9C4C0',
  Indéterminé: '#89929E',
};

export function potentielToGeoJSON(list: ParcellePotentiel[]): { fills: GeoJSON.FeatureCollection; labels: GeoJSON.FeatureCollection } {
  const fills: GeoJSON.Feature[] = [];
  const labels: GeoJSON.Feature[] = [];
  for (const p of list) {
    const lvl = p.pot.level;
    fills.push({ type: 'Feature', properties: { color: POT_COLORS[lvl], nul: lvl === 'Nul' ? 1 : 0 }, geometry: p.geometry });
    if (p.label && p.pot.empriseRestanteM2 != null && (lvl === 'Élevé' || lvl === 'Moyen')) {
      labels.push({
        type: 'Feature',
        properties: { label: `+${Math.round(p.pot.empriseRestanteM2).toLocaleString('fr-FR')} m²`, color: POT_COLORS[lvl] },
        geometry: { type: 'Point', coordinates: p.label },
      });
    }
  }
  return { fills: { type: 'FeatureCollection', features: fills }, labels: { type: 'FeatureCollection', features: labels } };
}

// ---------- Prix de vente au m² (DVF) ----------

export const PRIX_COLORS = { bas: '#1F7A55', moyen: '#4B5B57', haut: '#C2571A' };

export async function prixAuM2(b: Bounds): Promise<GeoJSON.FeatureCollection> {
  const [wM, hM] = sizeM(b);
  const rayon = Math.min(1500, Math.max(200, Math.round(Math.hypot(wM, hM) / 2)));
  const center: LngLat = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
  const r = await ventesAutour(center, rayon);
  const features: GeoJSON.Feature[] = [];
  const short: Partial<Record<TypeBien, string>> = { maison: 'Maison', appartement: 'Appt', terrain: 'Terrain' };
  for (const v of r.ventes) {
    if (v.lon == null || v.lat == null || v.prixM2 == null) continue;
    if (v.type !== 'maison' && v.type !== 'appartement' && v.type !== 'terrain') continue;
    const med = r.stats[v.type]?.medianeM2;
    const ratio = med ? v.prixM2 / med : 1;
    const color = ratio < 0.9 ? PRIX_COLORS.bas : ratio > 1.1 ? PRIX_COLORS.haut : PRIX_COLORS.moyen;
    features.push({
      type: 'Feature',
      properties: {
        color,
        label: `${v.prixM2.toLocaleString('fr-FR')} €/m²`,
        detail: `${short[v.type]} · ${v.date.slice(0, 4)}`,
        prix: v.prixM2,
      },
      geometry: { type: 'Point', coordinates: [v.lon, v.lat] },
    });
  }
  return { type: 'FeatureCollection', features };
}
