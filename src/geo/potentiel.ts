// Estimation indicative du potentiel constructible d'une parcelle.
// Le coefficient d'emprise au sol (CES) réel est écrit dans le règlement du PLU,
// qui n'est pas publié sous forme de données : on part d'une hypothèse par type
// de zone, que l'utilisateur peut ajuster.
import type { Zoning } from '../api/urbanisme';

export function defaultCes(z: Zoning | null | undefined): number {
  if (!z || z.status !== 'zone') return 0.4;
  switch (z.type) {
    case 'U':
      return 0.5;
    case 'AU':
      return 0.4;
    case 'A':
    case 'N':
      return 0;
    default:
      return 0.4;
  }
}

export type Potentiel = {
  terrainM2: number;
  batiM2: number;
  libreM2: number;
  batiPct: number;
  ces: number;
  empriseMaxM2: number;
  empriseRestanteM2: number;
  level: 'Élevé' | 'Moyen' | 'Faible' | 'Nul';
  explication: string;
};

export function computePotentiel(terrainM2: number, batiM2: number, ces: number, z: Zoning | null | undefined): Potentiel {
  const bati = Math.min(batiM2, terrainM2);
  const libre = Math.max(0, terrainM2 - bati);
  const empriseMax = terrainM2 * ces;
  const restante = Math.max(0, empriseMax - bati);
  let level: Potentiel['level'];
  if (ces === 0 || restante < 15) level = 'Nul';
  else if (restante >= 100) level = 'Élevé';
  else if (restante >= 40) level = 'Moyen';
  else level = 'Faible';

  const zoneTxt =
    z?.status === 'zone' && z.libelle ? `en zone ${z.libelle}` : z?.status === 'rnu' ? 'au RNU (règles nationales)' : 'dans cette zone';
  let explication: string;
  if ((z?.type === 'A' || z?.type === 'N') && ces === 0) {
    explication = `Zone ${z.type === 'A' ? 'agricole' : 'naturelle'} : les constructions nouvelles y sont en principe très limitées.`;
  } else {
    explication = `Hypothèse d'emprise maximale ${zoneTxt} : ${Math.round(ces * 100)} % du terrain, soit ${Math.round(
      empriseMax,
    ).toLocaleString('fr-FR')} m². Déjà bâti : ${Math.round(bati).toLocaleString('fr-FR')} m².`;
  }
  return {
    terrainM2,
    batiM2: bati,
    libreM2: libre,
    batiPct: terrainM2 > 0 ? bati / terrainM2 : 0,
    ces,
    empriseMaxM2: empriseMax,
    empriseRestanteM2: restante,
    level,
    explication,
  };
}
