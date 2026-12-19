// Ce rapprochement mesure des caractéristiques cadastrales, pas une identité ni une
// probabilité. Une emprise cadastrale et une surface habitable sont incomparables.
export type EtatCritere = 'proche' | 'a_verifier' | 'inconnu';
export type Critere = { nom: string; etat: EtatCritere; detail: string };
export type Niveau = 'proche' | 'partiel' | 'insuffisant';

export function concordance(input: {
  terrain: number;
  terrainAnnonce: number;
  tolerance: number;
  type: 'maison' | 'terrain' | 'appartement' | null;
  bati: number | null;
  habitable: number | null;
  contenanceOfficielle: boolean;
}): { score: number; niveau: Niveau; criteres: Critere[]; raisons: string[] } {
  const { terrain, terrainAnnonce, tolerance, type, bati, habitable, contenanceOfficielle } = input;
  const ecart = Math.abs(terrain - terrainAnnonce);
  const marge = Math.max(3, terrainAnnonce * tolerance);
  const ratio = marge > 0 ? ecart / marge : Infinity;
  const surfaceOK = contenanceOfficielle && Number.isFinite(ratio) && ratio <= 1;
  const criteres: Critere[] = [{
    nom: 'Surface du terrain',
    etat: !contenanceOfficielle ? 'inconnu' : surfaceOK ? 'proche' : 'a_verifier',
    detail: `${Math.round(terrain).toLocaleString('fr-FR')} m² (${contenanceOfficielle ? 'cadastre' : 'mesure approximative du contour'}) · annonce : ${terrainAnnonce.toLocaleString('fr-FR')} m² · écart : ${Math.round(ecart)} m²`,
  }];
  const batiConnu = bati !== null && Number.isFinite(bati) && bati >= 0;
  let batiProche = false;
  if (type === 'maison' || type === 'terrain') {
    batiProche = batiConnu && (type === 'maison' ? bati! >= 15 : bati! < 15);
    criteres.push({
      nom: 'Bâtiments recensés (IGN)',
      etat: !batiConnu ? 'inconnu' : batiProche ? 'proche' : 'a_verifier',
      detail: !batiConnu ? 'Données indisponibles ou incomplètes.' :
        bati! < 15 ? 'Pas de bâtiment significatif recensé (moins de 15 m²). La construction réelle reste à vérifier.' :
        `${Math.round(bati!)} m² d’emprise au sol recensée. L’usage des bâtiments reste à vérifier.`,
    });
  }
  if (habitable !== null && type === 'maison') {
    criteres.push({ nom: 'Surface habitable', etat: 'inconnu',
      detail: `Annonce : ${habitable} m². L’emprise au sol n’est pas une surface habitable : ce critère n’est pas noté.` });
  }
  const niveau: Niveau = !contenanceOfficielle || !batiConnu ? 'insuffisant' :
    surfaceOK && batiProche ? 'proche' : 'partiel';
  // Score interne uniquement : une mesure de similarité de la surface. Les
  // données inconnues ne participent pas au calcul et ne sont pas un écart.
  const score = Math.round(100 * Math.max(0, 1 - ratio));
  return { score, niveau, criteres, raisons: criteres.map(c => c.detail) };
}

// WFS peut indiquer numberMatched comme un nombre ou "unknown".
export function nombreResultats(value: unknown): number | null {
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  if (typeof value === 'string' && !/^\d+$/.test(value)) return null;
  const n = Number(value);
  return Number.isSafeInteger(n) && n >= 0 ? n : null;
}

export function pageComplete(matched: unknown, returned: number, limit: number): boolean {
  const total = nombreResultats(matched);
  return total !== null ? returned === total : returned < limit;
}
