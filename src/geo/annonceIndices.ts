// Ne retenir que ce qui figure explicitement dans le texte de l'annonce.
export type TypeAnnonce = 'maison' | 'terrain' | 'appartement';
export type Annonce = {
  type: TypeAnnonce | null;
  terrain: number | null;
  habitable: number | null;
  pieces: number | null;
  prix: number | null;
  codePostal: string | null;
  ville: string | null;
  surfacesTerrain?: number[];
  surfacesHabitables?: number[];
  adresse?: string | null;
  dpe?: string | null;
};

const nombre = (s: string) => Number(s.replace(/[\s\u00a0\u202f]/g, '').replace(/\.(?=\d{3}(?:\D|$))/g, '').replace(',', '.'));
const M2 = '(\\d{1,3}(?:[ .]?\\d{3})*(?:[.,]\\d+)?)\\s*(?:m²|m2|mètres? carrés)';
const NON_HABITABLE = '(?!\\s*(?:au sol|de terrain|de garage|de terrasse|de jardin|de dépendances?|utiles?|de plancher))';
const normaliser = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export function memeAdresse(a: string, b: string): boolean {
  return normaliser(a) === normaliser(b);
}

export function lireAnnonce(texte: string): Annonce {
  const t = texte.replace(/\u00a0|\u202f/g, ' ');
  const low = t.toLowerCase();
  const type: TypeAnnonce | null = /\bterrain à bâtir\b|^\s*terrain\b/.test(low)
    ? 'terrain'
    : /\bmaison\b|\bvilla\b|\bpavillon\b|\blongère\b|\blongere\b|\bfermette\b/.test(low)
      ? 'maison'
      : /\bappartement\b|\bstudio\b|\bt[1-6]\b/.test(low)
        ? 'appartement' : null;
  const surfaces = (patterns: RegExp[]) => [...new Set(patterns.flatMap(p => [...low.matchAll(p)].map(m => Math.round(nombre(m[1])))).filter(n => Number.isFinite(n) && n > 0))];
  const surfacesTerrain = surfaces([
    new RegExp(`(?:surface (?:du )?terrain|terrain|parcelle)\\s*(?:(?:clos|arboré|constructible)(?:\\s+et\\s+arboré)?)?\\s*:?\\s*(?:de\\s*|d['’]environ\\s*)?${M2}`, 'g'),
    new RegExp(`${M2}\\s*(?:de |d'un )?(?:terrain|parcelle)`, 'g'),
  ]);
  if (type === 'terrain' && !surfacesTerrain.length) {
    surfacesTerrain.push(...surfaces([new RegExp(`^\\s*terrain(?: à bâtir)?\\s*${M2}`, 'g')]));
  }
  const surfacesHabitables = surfaces([
    new RegExp(`(?:surface habitable|superficie habitable|habitable|surface du logement)\\s*:?\\s*(?:de\\s*)?${M2}`, 'g'),
    new RegExp(`${M2}\\s*habitables?`, 'g'),
    new RegExp(`(?:^|[\\n.·])\\s*surface\\s*:?\\s*${M2}${NON_HABITABLE}`, 'g'),
    new RegExp(`(?:maison|villa|appartement|studio|pavillon)(?:\\s+\\d{1,2}\\s+pi[eè]ces?)?\\s*(?:de\\s*|:)?\\s*${M2}${NON_HABITABLE}`, 'g'),
  ]);
  const terrain = surfacesTerrain.length === 1 ? surfacesTerrain[0] : null;
  const habitable = surfacesHabitables.length === 1 ? surfacesHabitables[0] : null;
  const pm = low.match(/(\d{1,2})\s*pi[eè]ces?/);
  const prixM = t.match(/(?:^|[^\d])(\d{1,3}(?:[ .]\d{3})+|\d{4,})\s*€/);
  // Exiger une ligne de localisation, ou un code postal accolé à un nom.
  // Les identifiants, montants et numéros de téléphone ne sont pas un code postal.
  const lieux = t.split(/[\n·|;]/).map(l => l.trim());
  let codePostal: string | null = null;
  let ville: string | null = null;
  for (const l of lieux) {
    const clean = l.replace(/^(?:ville|commune|localisation)\s*:\s*/i, '');
    const m = clean.match(/^([\p{L}][\p{L}'’ -]{1,60})\s*\(?((?:0[1-9]|[1-8]\d|9[0-8])\d{3})\)?$/u)
      ?? clean.match(/^((?:0[1-9]|[1-8]\d|9[0-8])\d{3})\s+([\p{L}][\p{L}'’ -]{1,60})$/u);
    if (!m) continue;
    const pcFirst = /^\d/.test(m[1]);
    const v = (pcFirst ? m[2] : m[1]).trim();
    if (/^(prix|référence|ref|agence|honoraires)\b/i.test(v)) continue;
    codePostal = pcFirst ? m[1] : m[2];
    ville = v;
    break;
  }
  // Adresse complète explicitement attribuée au bien, jamais une adresse d'agence.
  // Une confirmation manuelle reste nécessaire.
  const adresseLigne = lieux.find(l => /^(?:adresse du bien|adresse du logement|adresse de la maison|adresse du terrain)\s*:/i.test(l));
  const adressePossible = lieux.find(l => adresseComplete(l) && /\b(rue|avenue|boulevard|allée|chemin|impasse|route|place|quai|cours|passage)\b/i.test(l));
  const adresse = adresseLigne?.replace(/^[^:]+:\s*/, '')?.trim() ?? adressePossible ?? null;
  const dpe = t.match(/\b(?:DPE|classe énergie|classe énergétique)\s*:?\s*([A-G])\b/i)?.[1]?.toUpperCase() ?? null;
  return { type, terrain: terrain && terrain > 0 ? terrain : null, habitable: habitable && habitable > 0 ? habitable : null,
    pieces: pm ? Number(pm[1]) : null, prix: prixM ? nombre(prixM[1]) : null, codePostal, ville, adresse, dpe, surfacesTerrain, surfacesHabitables };
}

export function adresseComplete(s: string): boolean {
  // Format BAN courant : numéro, voie, code postal, commune.
  return /^\s*\d{1,5}\s*(?:bis|ter|quater)?\s+\p{L}[^\n]{2,100}\s+\d{5}\s+\p{L}[\p{L}'’ -]{1,60}\s*$/iu.test(s);
}

export function nettoyerTexte(s: string): string {
  return s.replace(/\b[\w.%+-]+@[\w.-]+\.[a-z]{2,}\b/gi, '[email retiré]')
    .replace(/(?<!\d)(?:(?:\+33|0033)\s*|0)[1-9](?:[ .-]?\d{2}){4}(?!\d)/g, '[téléphone retiré]')
    .replace(/https?:\/\/[^\s]+/gi, '[lien retiré]').slice(0, 6000);
}
