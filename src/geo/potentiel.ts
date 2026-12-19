// Simulation d'emprise au sol, et non droit à construire.
import type { Zoning } from '../api/urbanisme';

export function defaultCes(z: Zoning | null | undefined): number | null {
  if (!z || z.status !== 'zone' || z.multi || z.coverage == null || z.coverage < 0.98) return null;
  if (z.type === 'U') return 0.5;
  if (z.type === 'AU') return 0.4;
  return null;
}

export type Potentiel = {
  terrainM2: number;
  batiM2: number;
  libreM2: number;
  batiPct: number;
  ces: number | null;
  empriseMaxM2: number | null;
  empriseRestanteM2: number | null;
  level: 'Élevé' | 'Moyen' | 'Faible' | 'Nul' | 'Indéterminé';
  explication: string;
};

export function computePotentiel(terrainM2: number, batiM2: number, ces: number | null, z: Zoning | null | undefined): Potentiel {
  const valid = Number.isFinite(terrainM2) && terrainM2 > 0 && Number.isFinite(batiM2) && batiM2 >= 0;
  const terrain = valid ? terrainM2 : 0;
  const bati = valid ? Math.min(batiM2, terrain) : 0;
  const taux = valid && ces != null && Number.isFinite(ces) && ces >= 0 && ces <= 1 ? ces : null;
  const empriseMax = taux == null ? null : terrain * taux;
  const restante = empriseMax == null ? null : Math.max(0, empriseMax - bati);
  const level: Potentiel['level'] = restante == null ? 'Indéterminé' : restante < 15 ? 'Nul' : restante >= 100 ? 'Élevé' : restante >= 40 ? 'Moyen' : 'Faible';
  const explication = taux == null
    ? z?.multi ? 'Plusieurs zones concernent le terrain. Consultez leurs règlements avant toute simulation.'
      : 'Le taux réel d’emprise au sol n’est pas connu. Consultez les règles locales ou choisissez une hypothèse.'
    : `Simulation avec ${Math.round(taux * 100)} % du terrain occupable par des bâtiments. Ce taux est une hypothèse, pas une autorisation de construire.`;
  return { terrainM2: terrain, batiM2: bati, libreM2: terrain - bati, batiPct: terrain ? bati / terrain : 0, ces: taux, empriseMaxM2: empriseMax, empriseRestanteM2: restante, level, explication };
}
