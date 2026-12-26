// Recherche de ventes DVF par caractéristiques, autour d'un lieu (rayon jusqu'à 1,5 km).
import { ventesAutour, type Vente } from './ventes';
import type { LngLat } from '../geo/geometry';

export type TypeRecherche = 'maison' | 'appartement' | 'terrain';

export type Criteres = {
  type: TypeRecherche;
  surfaceMin?: number;
  surfaceMax?: number;
  terrainMin?: number;
  piecesMin?: number;
  prixMax?: number;
  annees: 3 | 5;
};

export type Lieu = { label: string; center: LngLat };

export function correspond(v: Vente, c: Criteres): boolean {
  if (v.type !== c.type) return false;
  const surface = c.type === 'terrain' ? v.terrain : v.surface;
  if (c.surfaceMin && (surface == null || surface < c.surfaceMin)) return false;
  if (c.surfaceMax && (surface == null || surface > c.surfaceMax)) return false;
  if (c.terrainMin && c.type !== 'terrain' && (v.terrain == null || v.terrain < c.terrainMin)) return false;
  if (c.piecesMin && c.type !== 'terrain' && (v.pieces == null || v.pieces < c.piecesMin)) return false;
  if (c.prixMax && (v.valeur == null || v.valeur > c.prixMax)) return false;
  return true;
}

export async function rechercherVentes(lieu: Lieu, rayon: number, c: Criteres): Promise<Vente[]> {
  const depuis = new Date().getFullYear() - c.annees;
  const r = await ventesAutour(lieu.center, rayon, depuis, true);
  if (!r.couverture.complete)
    throw new Error('Toutes les données de ce secteur ne sont pas disponibles. Réessayez ou réduisez le rayon.');
  return r.ventes.filter((v) => correspond(v, c));
}

export function resumeCriteres(c: Criteres): string {
  const t = c.type === 'maison' ? 'Maison' : c.type === 'appartement' ? 'Appartement' : 'Terrain';
  const parts: string[] = [t];
  if (c.surfaceMin || c.surfaceMax) {
    parts.push(
      c.surfaceMin && c.surfaceMax
        ? `${c.surfaceMin} à ${c.surfaceMax} m²`
        : c.surfaceMin
          ? `≥ ${c.surfaceMin} m²`
          : `≤ ${c.surfaceMax} m²`,
    );
  }
  if (c.terrainMin) parts.push(`terrain ≥ ${c.terrainMin} m²`);
  if (c.piecesMin) parts.push(`${c.piecesMin} pièces et +`);
  parts.push(c.prixMax ? `≤ ${c.prixMax.toLocaleString('fr-FR')} €` : 'tout prix');
  return parts.join(' · ');
}
