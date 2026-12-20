// Ce rapprochement mesure des caractéristiques cadastrales, pas une identité ni une
// probabilité. Une emprise cadastrale et une surface habitable sont incomparables.
export type EtatCritere = 'proche' | 'a_verifier' | 'inconnu';
export type Critere = { nom: string; etat: EtatCritere; detail: string };
export type Niveau = 'proche' | 'partiel' | 'insuffisant';

// Réduire l’avantage d’un terrain exact quand une maison peut être comparée
// à un diagnostic. Même pondération avant et après le chargement du bâti.
export function pointsTerrain(ratio: number, maison: boolean) {
  if (!Number.isFinite(ratio)) return 0;
  if (!maison) return 45 * Math.max(0, 1 - ratio);
  return Math.max(-36, 36 - 20 * ratio);
}

export function concordance(input: {
  terrain: number;
  terrainAnnonce: number | null;
  tolerance: number;
  type: 'maison' | 'terrain' | 'appartement' | null;
  bati: number | null;
  habitable: number | null;
  contenanceOfficielle: boolean;
  principale?: number | null;
  emprise?: number | null;
  diagnostic?: { points: number; criteres: Critere[] };
}): { score: number; niveau: Niveau; criteres: Critere[]; raisons: string[] } {
  const { terrain, terrainAnnonce, tolerance, type, bati, habitable, contenanceOfficielle } = input;
  const ecart = terrainAnnonce ? Math.abs(terrain - terrainAnnonce) : Infinity;
  const marge = Math.max(3, (terrainAnnonce ?? 0) * tolerance);
  const ratio = marge > 0 ? ecart / marge : Infinity;
  const surfaceOK = contenanceOfficielle && Number.isFinite(ratio) && ratio <= 1;
  const criteres: Critere[] = terrainAnnonce ? [{
    nom: 'Surface du terrain',
    etat: !contenanceOfficielle ? 'inconnu' : surfaceOK ? 'proche' : 'a_verifier',
    detail: `${Math.round(terrain).toLocaleString('fr-FR')} m² (${contenanceOfficielle ? 'cadastre' : 'mesure approximative du contour'}) · annonce : ${terrainAnnonce.toLocaleString('fr-FR')} m² · écart : ${Math.round(ecart)} m²`,
  }] : [];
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
  let score = contenanceOfficielle ? pointsTerrain(ratio, type === 'maison') : 0;
  if (batiConnu && (type === 'maison' || type === 'terrain')) score += batiProche ? 10 : -25;
  if (type === 'maison') {
    if (input.emprise) {
      const mesure = input.principale;
      const delta = mesure == null ? null : Math.abs(mesure - input.emprise) / input.emprise;
      if (delta !== null) score += delta <= .12 ? 24 : delta <= .25 ? 5 : -20;
      criteres.push({ nom: 'Emprise de la maison', etat: delta === null ? 'inconnu' : delta <= .12 ? 'proche' : 'a_verifier',
        detail: mesure == null ? 'Bâtiment principal non identifié.' : 'Annonce ' + input.emprise + ' m² · bâtiment résidentiel IGN ' + Math.round(mesure) + ' m²' });
    }
    const diagnostic = input.diagnostic;
    if (diagnostic) {
      score += diagnostic.points;
      criteres.push(...diagnostic.criteres);
    }
    if (habitable && !diagnostic?.criteres.some(c => c.nom === 'Surface habitable')) {
      criteres.push({nom:'Surface habitable', etat:'inconnu',
        detail: 'Annonce ' + habitable + ' m² · surface habitable ADEME indisponible. Les étages et annexes peuvent modifier l’emprise.'});
    }
  }
  const niveau: Niveau = !contenanceOfficielle || !batiConnu ? 'insuffisant' :
    (surfaceOK || (!terrainAnnonce && (input.diagnostic?.points ?? 0) >= 30)) && batiProche && !criteres.some(c => c.etat === 'a_verifier') ? 'proche' : 'partiel';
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
