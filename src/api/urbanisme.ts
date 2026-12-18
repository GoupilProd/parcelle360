// Zonage du PLU via l'API Carto, module Géoportail de l'urbanisme (GPU).
// Doc : https://apicarto.ign.fr/api/doc/gpu
import { getJson, qs } from './http';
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
};

function normalizeType(t: string | undefined): ZoneType {
  const v = (t ?? '').toUpperCase();
  if (v.startsWith('AU')) return 'AU';
  if (v.startsWith('U')) return 'U';
  if (v.startsWith('A')) return 'A';
  if (v.startsWith('N')) return 'N';
  return 'autre';
}

export async function zoningAt(point: LngLat, codeInsee: string): Promise<Zoning> {
  const gpuUrl = `https://www.geoportail-urbanisme.gouv.fr/map/#tile=1&lon=${point[0]}&lat=${point[1]}&zoom=18`;
  const geom = JSON.stringify({ type: 'Point', coordinates: point });
  const zones = await getJson<{ features: { properties: Record<string, any> }[] }>(
    `${BASE}/zone-urba?${qs({ geom })}`,
  );
  const z = zones.features?.[0]?.properties;
  if (z) {
    const partition: string = z.partition ?? '';
    const doc = partition.startsWith('DU_') ? (z.typezone ? 'PLU / PLUi' : 'Document d\'urbanisme') : 'Document d\'urbanisme';
    return {
      status: 'zone',
      libelle: z.libelle ?? undefined,
      libelleLong: z.libelong ?? undefined,
      type: normalizeType(z.typezone),
      document: z.typedoc ?? doc,
      reglementUrl: typeof z.urlfic === 'string' && z.urlfic.startsWith('http') ? z.urlfic : undefined,
      dateApprobation: z.datappro ?? z.datvalid ?? undefined,
      gpuUrl,
    };
  }
  // Pas de zone : commune au RNU ou document non publié sur le GPU
  try {
    const muni = await getJson<{ features: { properties: Record<string, any> }[] }>(
      `${BASE}/municipality?${qs({ insee: codeInsee })}`,
    );
    const m = muni.features?.[0]?.properties;
    if (m?.is_rnu) return { status: 'rnu', gpuUrl };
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
