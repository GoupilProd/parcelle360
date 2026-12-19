// Ventes immobilières (DVF) via le serveur parcelle360 (dossier server/ du dépôt).
import { getJson, qs } from './http';
import type { LngLat } from '../geo/geometry';

export const SERVER_URL = 'https://parcelle360-api.digidix44600.workers.dev';

export type TypeBien = 'maison' | 'appartement' | 'terrain' | 'local' | 'autre';

export type Vente = {
  id: string;
  date: string;
  nature: string;
  valeur: number | null;
  type: TypeBien;
  surface: number | null;
  pieces: number | null;
  terrain: number | null;
  terrainABatir: boolean;
  lots: number;
  prixM2: number | null;
  adresse: string;
  commune: string;
  parcelles: string[];
  lon: number | null;
  lat: number | null;
  distance: number;
};

export type StatType = {
  nombre: number;
  medianeM2: number;
  bas: number;
  haut: number;
  parAnnee: Record<string, { nombre: number; medianeM2: number }>;
};

export type VentesResult = {
  rayon: number;
  nombre: number;
  stats: Partial<Record<'maison' | 'appartement' | 'terrain', StatType>>;
  ventes: Vente[];
  page?: { offset: number; limit: number; total: number; nextOffset: number | null };
  couverture?: { sectionsTrouvees: number; sectionsConsultees: number; sectionsEchec: number; complete: boolean };
};

export async function ventesAutour(point: LngLat, rayon = 500, depuis?: number, filtres?: { type?: TypeBien; surfaceMin?: number; surfaceMax?: number; terrainMin?: number; piecesMin?: number; prixMax?: number; parcelle?: string; offset?: number }): Promise<VentesResult> {
  const annee = depuis ?? new Date().getFullYear() - 5;
  return getJson<VentesResult>(
    `${SERVER_URL}/v1/ventes?${qs({ lon: point[0].toFixed(6), lat: point[1].toFixed(6), rayon, depuis: annee, ...filtres })}`,
    25000,
  );
}

export const TYPE_LABEL: Record<TypeBien, string> = {
  maison: 'Maison',
  appartement: 'Appartement',
  terrain: 'Terrain',
  local: 'Local commercial',
  autre: 'Autre',
};

export function formatEuros(v: number | null | undefined): string {
  if (v == null) return '—';
  if (v >= 1_000_000) return `${(v / 1_000_000).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} M€`;
  return `${Math.round(v).toLocaleString('fr-FR')} €`;
}
