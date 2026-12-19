// Diagnostics de performance énergétique (ADEME, logements existants depuis juillet 2021).
// Doc : https://data.ademe.fr/datasets/dpe03existant
import { getJson, qs } from './http';
import type { LngLat } from '../geo/geometry';

const BASE = 'https://data.ademe.fr/data-fair/api/v1/datasets/dpe03existant/lines';

export type Dpe = {
  id: string;
  address: string;
  date: string;
  energy: string; // A..G
  ges: string; // A..G
  kwh: number | null;
  co2: number | null;
  surface: number | null;
  type: string | null;
  year: number | null;
};

const FIELDS = [
  'numero_dpe',
  'adresse_ban',
  'date_etablissement_dpe',
  'etiquette_dpe',
  'etiquette_ges',
  'conso_5_usages_par_m2_ep',
  'emission_ges_5_usages_par_m2',
  'surface_habitable_logement',
  'type_batiment',
  'annee_construction',
];

/** DPE situés à moins de `radiusM` mètres du point, les plus récents d'abord. */
export async function dpeNear(point: LngLat, radiusM = 40): Promise<Dpe[]> {
  const data = await getJson<{ results: Record<string, any>[] }>(
    `${BASE}?${qs({
      geo_distance: `${point[0]},${point[1]},${radiusM}`,
      size: 20,
      sort: '-date_etablissement_dpe',
      select: FIELDS.join(','),
    })}`,
  );
  if (!Array.isArray(data.results)) throw new Error('Réponse ADEME invalide');
  return data.results.filter(r => r.numero_dpe != null).map((r) => ({
    id: String(r.numero_dpe),
    address: r.adresse_ban ?? '',
    date: r.date_etablissement_dpe ?? '',
    energy: r.etiquette_dpe ?? '?',
    ges: r.etiquette_ges ?? '?',
    kwh: typeof r.conso_5_usages_par_m2_ep === 'number' ? Math.round(r.conso_5_usages_par_m2_ep) : null,
    co2: typeof r.emission_ges_5_usages_par_m2 === 'number' ? Math.round(r.emission_ges_5_usages_par_m2) : null,
    surface: typeof r.surface_habitable_logement === 'number' ? r.surface_habitable_logement : null,
    type: r.type_batiment ?? null,
    year: typeof r.annee_construction === 'number' ? r.annee_construction : null,
  }));
}

export const DPE_COLORS: Record<string, string> = {
  A: '#009C6D',
  B: '#52B153',
  C: '#A5CC74',
  D: '#F4E70F',
  E: '#F2A541',
  F: '#EB6A33',
  G: '#D7221F',
};
