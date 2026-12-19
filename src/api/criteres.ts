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
  const filters = { type: c.type, surfaceMin: c.surfaceMin, surfaceMax: c.surfaceMax, terrainMin: c.terrainMin, piecesMin: c.piecesMin, prixMax: c.prixMax };
  const first = await ventesAutour(lieu.center, rayon, depuis, filters);
  if (first.couverture?.complete === false)
    throw new Error('Toutes les données de ce secteur ne sont pas disponibles. Réessayez ou réduisez le rayon.');
  if (!first.page && first.nombre > first.ventes.length)
    throw new Error('Recherche incomplète : une mise à jour du service de ventes est nécessaire.');
  const results = [...first.ventes];
  let next = first.page?.nextOffset ?? null;
  // Évite une boucle longue ou incohérente en cas de réponse serveur incorrecte.
  for (let i = 0; next != null; i++) {
    if (i >= 20) throw new Error('Trop de résultats. Réduisez le rayon ou précisez vos critères.');
    const page = await ventesAutour(lieu.center, rayon, depuis, { ...filters, offset: next });
    if (!page.page || page.page.offset !== next || page.couverture?.complete === false || page.page.total !== first.page?.total)
      throw new Error('Données modifiées ou incomplètes. Relancez la recherche.');
    results.push(...page.ventes);
    if (page.page.nextOffset != null && page.page.nextOffset <= next) throw new Error('Pagination indisponible.');
    next = page.page.nextOffset;
  }
  return [...new Map(results.filter(v => correspond(v, c)).map(v => [v.id, v])).values()].sort((a,b) => b.date.localeCompare(a.date));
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
