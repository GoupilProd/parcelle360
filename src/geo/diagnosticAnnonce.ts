import type { Annonce } from './annonceIndices';
import type { Critere } from './concordance';

export type Diagnostic = {
  point: [number, number];
  id: string;
  habitable: number | null;
  kwh: number | null;
  co2: number | null;
  dateDpe: string | null;
  dpe: string | null;
  ges: string | null;
};

const mesure = (v: unknown) => {
  const n = typeof v === 'string' && /^\d+(?:[.,]\d+)?$/.test(v.trim()) ? Number(v.trim().replace(',','.')) : v;
  return typeof n === 'number' && Number.isFinite(n) && n >= 0 ? n : null;
};
const classe = (v: unknown) => typeof v === 'string' && /^[A-G]$/i.test(v.trim()) ? v.trim().toUpperCase() : null;

export function lireDiagnostic(r: Record<string, unknown>, code: string): Diagnostic | null {
  if (r.code_insee_ban !== code || String(r.type_batiment).toLowerCase() !== 'maison'
    || !/^\d+/.test(String(r.numero_voie_ban ?? '')) || !r.numero_dpe) return null;
  const coords = String(r._geopoint ?? '').split(',');
  if (coords.length !== 2 || coords.some(v => !v.trim())) return null;
  const [lat, lon] = coords.map(Number);
  if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) return null;
  return { point: [lon,lat], id: String(r.numero_dpe),
    habitable: mesure(r.surface_habitable_logement) || null,
    kwh: mesure(r.conso_5_usages_par_m2_ep), co2: mesure(r.emission_ges_5_usages_par_m2),
    dateDpe: typeof r.date_etablissement_dpe === 'string' ? r.date_etablissement_dpe.match(/^\d{4}-\d{2}-\d{2}(?=T|$)/)?.[0] ?? null : null,
    dpe: classe(r.etiquette_dpe), ges: classe(r.etiquette_ges) };
}

// Une date explicite peut lever une ambiguïté. Ne jamais choisir le DPE
// qui maximise le score simplement parce que ses valeurs nous arrangent.
export function diagnosticUnique(rows: Diagnostic[], date?: string | null): Diagnostic | null {
  const distinct = [...new Map(rows.map(d => [d.id,d])).values()];
  if (distinct.length === 1) return distinct[0];
  const exact = date ? distinct.filter(d => d.dateDpe === date) : [];
  return exact.length === 1 ? exact[0] : null;
}

export function comparerDiagnostic(a: Annonce, d: Diagnostic | null) {
  const criteres: Critere[] = [];
  let points = 0;
  const mesureComparee = (key: 'habitable'|'kwh'|'co2', nom: string, unite: string, poids: number, marge: number) => {
    const cible = a[key], valeur = d?.[key];
    if (cible == null || valeur == null) return;
    const delta = Math.abs(cible - valeur);
    const proche = delta <= marge;
    if (key === 'habitable') {
      const ratio = delta / cible;
      points += proche ? poids : ratio <= .10 ? 8 : ratio <= .20 ? -9 : -32;
    } else {
      points += proche ? poids : delta <= marge * 3 ? 0 : -poids * .65;
    }
    criteres.push({ nom, etat: proche ? 'proche' : 'a_verifier',
      detail: 'Annonce ' + cible + ' · ADEME ' + valeur.toLocaleString('fr-FR') + ' ' + unite });
  };
  mesureComparee('habitable', 'Surface habitable', 'm²', 32, Math.max(3, (a.habitable ?? 0) * .05));
  mesureComparee('kwh', 'Énergie primaire', 'kWh/m²/an', 18, 1);
  mesureComparee('co2', 'Émissions', 'kg CO₂/m²/an', 14, 1);
  for (const [key, nom, poids] of [['dateDpe','Date du DPE',16],['dpe','Classe énergie',5],['ges','Classe climat',4]] as const) {
    const cible = a[key], valeur = d?.[key];
    if (!cible || !valeur) continue;
    const proche = cible === valeur;
    points += proche ? poids : -poids / 2;
    const afficher = (s: string) => key === 'dateDpe' ? s.split('-').reverse().join('/') : s;
    criteres.push({nom, etat: proche ? 'proche' : 'a_verifier', detail: 'Annonce ' + afficher(cible) + ' · ADEME ' + afficher(valeur)});
  }
  return { points, criteres };
}

// Deux mesures concordantes au minimum pour explorer au-delà de la liste cadastrale.
export function rechercheEnergie(a: Annonce) {
  return a.type === 'maison' && [a.habitable, a.kwh, a.co2, a.dateDpe].filter(v => v != null).length >= 2;
}

export function pistesEnergie(a: Annonce, liste: Diagnostic[]) {
  if (!rechercheEnergie(a)) return [];
  return liste.map(d => ({ d, ...comparerDiagnostic(a, d) }))
    .filter(x => x.criteres.filter(c => !c.nom.startsWith('Classe') && c.etat === 'proche').length >= 2)
    .sort((x,y) => y.points - x.points).map(x => x.d);
}
