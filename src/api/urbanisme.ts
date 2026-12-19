// Zonage du PLU via l'API Carto, module Géoportail de l'urbanisme (GPU).
// Doc : https://apicarto.ign.fr/api/doc/gpu
import { getJson, qs } from './http';
import { feature, featureCollection } from '@turf/helpers';
import { intersect } from '@turf/intersect';
import { bbox, geometryAreaM2 } from '../geo/geometry';
import type { LngLat } from '../geo/geometry';

const BASE = 'https://apicarto.ign.fr/api/gpu';

export type ZoneType = 'U' | 'AU' | 'A' | 'N' | 'autre';

export type Zoning = {
  status: 'zone' | 'rnu' | 'inconnu';
  libelle?: string; // ex. UB
  libelleLong?: string; // ex. Zone urbaine mixte
  type?: ZoneType;
  document?: string; // ex. PLU, PLUi, POS, CC
  reglementUrl?: string;
  dateApprobation?: string;
  gpuUrl: string;
  multi?: boolean;
  coverage?: number; // fraction de la parcelle effectivement couverte
};

function normalizeType(t: string | undefined): ZoneType {
  const v = (t ?? '').toUpperCase();
  if (v === 'AUTRE') return 'autre';
  if (v.startsWith('AU')) return 'AU';
  if (v.startsWith('U')) return 'U';
  if (v.startsWith('A')) return 'A';
  if (v.startsWith('N')) return 'N';
  return 'autre';
}

type Polygon = GeoJSON.Polygon | GeoJSON.MultiPolygon;
type ZoneFeature = { geometry: Polygon; bounds?: ReturnType<typeof bbox>; properties: Record<string, any> };

// Une zone touchant seulement une limite ne suffit pas. Si plusieurs zones
// recouvrent le terrain, aucun taux automatique n'est proposé.
export function zoningForGeometry(parcel: Polygon, zones: ZoneFeature[], gpuUrl: string): Zoning | null {
  const area = geometryAreaM2(parcel);
  if (!(area > 0)) return null;
  const hits = new Map<string, { properties: ZoneFeature['properties']; area: number }>();
  const [w,s,e,n] = bbox(parcel);
  for (const z of zones) {
    if (!z.geometry || !['Polygon','MultiPolygon'].includes(z.geometry.type)) continue;
    const [zw,zs,ze,zn] = z.bounds ?? bbox(z.geometry);
    if (ze < w || zw > e || zn < s || zs > n) continue;
    const cut = intersect(featureCollection([feature(parcel), feature(z.geometry)]));
    if (!cut) continue;
    const part = geometryAreaM2(cut.geometry);
    if (part <= Math.min(0.1, area * 0.001)) continue;
    const key = [z.properties.partition, z.properties.libelle, z.properties.typezone].join('|');
    const old = hits.get(key);
    hits.set(key, { properties: z.properties, area: Math.max(old?.area ?? 0, part) });
  }
  if (!hits.size) return null;
  const list = [...hits.values()];
  const z = list[0].properties;
  if (list.length > 1) return {
    status: 'zone', type: 'autre', multi: true,
    libelle: [...new Set(list.map(x => x.properties.libelle ?? '?'))].join(' / '),
    libelleLong: 'Plusieurs zones couvrent cette parcelle', gpuUrl,
  };
  return {
    status: 'zone', libelle: z.libelle, libelleLong: z.libelong,
    type: normalizeType(z.typezone), document: z.typedoc,
    coverage: Math.min(1, list[0].area / area),
    reglementUrl: typeof z.urlfic === 'string' && z.urlfic.startsWith('https://') ? z.urlfic : undefined,
    dateApprobation: z.datappro ?? z.datvalid, gpuUrl,
  };
}

export async function zoningAt(point: LngLat, codeInsee: string, parcel: Polygon): Promise<Zoning> {
  const gpuUrl = `https://www.geoportail-urbanisme.gouv.fr/map/#tile=1&lon=${point[0]}&lat=${point[1]}&zoom=18`;
  const [w,s,e,n] = bbox(parcel);
  const geom = JSON.stringify({ type: 'Polygon', coordinates: [[[w,s],[e,s],[e,n],[w,n],[w,s]]] });
  const zones = await getJson<{ features: ZoneFeature[] }>(`${BASE}/zone-urba?${qs({ geom })}`);
  const result = zoningForGeometry(parcel, zones.features ?? [], gpuUrl);
  if (result) return result;
  // Pas de zone : commune au RNU ou document non publié sur le GPU
  try {
    const muni = await getJson<{ features: { properties: Record<string, any> }[] }>(
      `${BASE}/municipality?${qs({ insee: codeInsee })}`,
    );
    const m = muni.features?.[0]?.properties;
    if (m?.is_rnu === true || m?.is_rnu === 1 || m?.is_rnu === 'true') return { status: 'rnu', gpuUrl };
  } catch {
    // on garde « inconnu »
  }
  return { status: 'inconnu', gpuUrl };
}

export const ZONE_TYPE_LABEL: Record<ZoneType, string> = {
  U: 'Zone urbaine',
  AU: 'Zone à urbaniser',
  A: 'Zone agricole',
  N: 'Zone naturelle',
  autre: 'Zone',
};
