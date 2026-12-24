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
  ges?: string | null;
  kwh?: number | null;
  co2?: number | null;
  dateDpe?: string | null; // AAAA-MM-JJ
  emprise?: number | null; // emprise du bâtiment principal, jamais la surface de plancher
  conflitsDpe?: string[];
  habitablePossible?: number | null; // lue dans le titre, à confirmer par la personne
};

const nombre = (s: string) => Number(s.replace(/[\s\u00a0\u202f]/g, '').replace(/\.(?=\d{3}(?:\D|$))/g, '').replace(',', '.'));
const M2 = '(\\d{1,3}(?:[ .]?\\d{3})*(?:[.,]\\d+)?)\\s*(?:m²|m2|mètres? carrés)';
const NON_HABITABLE = '(?!\\s*(?:au sol|de terrain|de garage|de terrasse|de jardin|de dépendances?|utiles?|de plancher))';
const normaliser = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

// En-têtes de listes annexes, pas les mots "proche" ou "similaire" dans
// un descriptif. Le même motif est utilisé dans la WebView et le texte collé.
export const TITRE_RECOMMANDATION = /^(?:(?:\d+ )?(?:annonces?|biens?|offres?|maisons?|appartements?|terrains?) (?:similaires?|a decouvrir|recommande+s?|suggere+s?|a proximite|dans le meme secteur)|(?:nos |les |d )?autres (?:annonces?|biens?|offres?|maisons?|appartements?|terrains?)|(?:des |ces |d autres )?(?:annonces?|biens?|offres?) (?:qui )?(?:pourrai(?:ent|t) vous interesser|peuvent vous interesser|susceptibles de vous interesser)|vous (?:pourriez (?:aussi |egalement )?(?:aimer|etre interesse)|aimerez (?:aussi|egalement)|pourriez etre interesse|pourraient vous interesser)|(?:a decouvrir|a voir|voir) (?:aussi|egalement|d autres annonces)|(?:nos |vos )?(?:recommandations|suggestions)(?: d annonces| de biens)?|(?:ces |les |nos )?(?:biens|annonces|maisons) (?:qui pourraient aussi vous plaire|qui pourraient vous plaire|qui vous ressemblent|a voir aussi|a ne pas manquer|que vous pourriez aimer)|dans le meme secteur$|decouvrez (?:aussi |egalement )?(?:nos |d autres |des )?(?:annonces|biens) (?:similaires|a proximite)|plus d annonces|dernieres annonces)(?: |$)/;

export function estTitreRecommandation(texte: string): boolean {
  const clean = normaliser(texte);
  return clean.length <= 180 && TITRE_RECOMMANDATION.test(clean);
}

/** Couper une copie de page dès le premier titre d'annonces annexes. */
export function isolerTexteAnnonce(texte: string): { texte: string; suggestionsIgnorees: boolean } {
  const lignes = texte.split(/\r?\n/);
  const fin = lignes.findIndex(ligne => estTitreRecommandation(ligne));
  return { texte: (fin < 0 ? texte : lignes.slice(0, fin).join('\n')).trim(), suggestionsIgnorees: fin >= 0 };
}

export function memeAdresse(a: string, b: string): boolean {
  return normaliser(a) === normaliser(b);
}

export function lireAnnonce(texte: string): Annonce {
  const t = isolerTexteAnnonce(texte).texte.replace(/\u00a0|\u202f/g, ' ');
  const low = t.toLowerCase()
    .replace(/(surface|superficie) habitable\s*\(loi boutin(?:\s*[-–]\s*hors autres surfaces)?\)/g, 'surface habitable')
    .replace(/(?:surface|superficie) (?:de la parcelle|du terrain|terrain)\s*\(m[²2]\)\s*:?\s*(\d+(?:[ .]\d{3})*(?:[.,]\d+)?)(?![\d.,]|[ ]+\d)(?:\s*m[²2])?/g, 'terrain : $1 m²')
    .replace(/surface habitable\s*\(m[²2]\)\s*:?\s*(\d+(?:[ .]\d{3})*(?:[.,]\d+)?)(?![\d.,]|[ ]+\d)(?:\s*m[²2])?/g, 'surface habitable : $1 m²');
  const type: TypeAnnonce | null = /\bterrain à bâtir\b|^\s*terrain\b/.test(low)
    ? 'terrain'
    : /\bmaison(?:nette)?\b|\bvilla\b|\bpavillon\b|\blongère\b|\blongere\b|\bfermette\b/.test(low)
      ? 'maison'
      : /\bappartement\b|\bstudio\b|\bt[1-6]\b/.test(low)
        ? 'appartement' : null;
  const surfaces = (patterns: RegExp[]) => [...new Set(patterns.flatMap(p => [...low.matchAll(p)].map(m => Math.round(nombre(m[1]) * 100) / 100)).filter(n => Number.isFinite(n) && n > 0))];
  const surfacesTerrain = surfaces([
    new RegExp(`(?:(?:surface|superficie) (?:totale )?(?:du )?terrain|terrain|parcelle)\\s*(?:(?:clos|arboré|constructible)(?:\\s+et\\s+arboré)?)?\\s*:?\\s*(?:de\\s*|d['’]environ\\s*)?${M2}`, 'g'),
    new RegExp(`${M2}[ \\t]*(?:de |d'un )?(?:terrain|parcelle)\\b(?![ \\t]*[:\\d])`, 'g'),
  ]);
  // Actes et ventes notariales. Ne pas additionner des parcelles distinctes.
  const unites = /(?<![\d.,])(?:(\d{1,4})\s*(?:hectares?|ha)\s*)?(\d{1,4})\s*(?:ares?|a)\s*(?:et\s+)?(\d{1,2})\s*(?:centiares?|ca)\b/g;
  for (const m of low.matchAll(unites)) {
    const avant = low.slice(Math.max(0, m.index! - 150), m.index!);
    if (!/\b(?:terrain|parcelle|cadastr[ée]|contenance)/.test(avant)) continue;
    if (m[1] && Number(m[2]) >= 100) continue;
    const metres = Number(m[1] ?? 0)*10000 + Number(m[2])*100 + Number(m[3]);
    if (metres > 0 && !surfacesTerrain.includes(metres)) surfacesTerrain.push(metres);
  }
  if (type === 'terrain' && !surfacesTerrain.length) {
    surfacesTerrain.push(...surfaces([new RegExp(`^\\s*terrain(?: à bâtir)?\\s*${M2}`, 'g')]));
  }
  const surfacesHabitables = surfaces([
    new RegExp(`(?:(?:surface|superficie) (?:totale )?habitable(?: totale)?|habitable|surface du logement)\\s*:?\\s*(?:de\\s*)?${M2}`, 'g'),
    new RegExp(`${M2}[ \\t]*habitables?`, 'g'),
    new RegExp(`(?:^|[\\n.·])\\s*surface\\s*:?\\s*${M2}${NON_HABITABLE}`, 'g'),
    new RegExp(`(?:maison|villa|appartement|studio|pavillon)(?:\\s+\\d{1,2}\\s+pi[eè]ces?)?\\s*(?:de\\s*|:)?\\s*${M2}${NON_HABITABLE}`, 'g'),
  ]);
  // Un titre arrondi à 100 m² peut décrire une surface détaillée de 99,6 m².
  // Conserver les deux choix si les valeurs ne se déduisent pas par arrondi.
  for (const list of [surfacesHabitables, surfacesTerrain]) {
    if (list.length !== 2) continue;
    const precise = list.find(n => !Number.isInteger(n));
    if (precise != null && list.includes(Math.round(precise))) list.splice(0,2,precise);
  }
  const terrain = surfacesTerrain.length === 1 ? surfacesTerrain[0] : null;
  const habitable = surfacesHabitables.length === 1 ? surfacesHabitables[0] : null;
  const pm = low.match(/nombre de pi[eè]ces\s*:?\s*(\d{1,2})\b/) ?? low.match(/(\d{1,2})\s*pi[eè]ces?/);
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
  const energie = lireEnergie(t);
  const emprises = surfaces([
    new RegExp(`(?:emprise au sol(?: (?:de la maison|du bâtiment))?|surface bâtie au sol)\\s*:?\\s*(?:de\\s*)?${M2}`, 'g'),
  ]);
  return { type, terrain: terrain && terrain > 0 ? terrain : null, habitable: habitable && habitable > 0 ? habitable : null,
    pieces: pm ? Number(pm[1]) : null, prix: prixM ? nombre(prixM[1]) : null, codePostal, ville, adresse,
    ...energie, emprise: emprises.length === 1 ? emprises[0] : null, surfacesTerrain, surfacesHabitables };
}


/** Dates explicites uniquement ; pas de correction automatique d'une date impossible. */
export function dateDpeISO(s: string): string | null {
  const clean = s.trim();
  const iso = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const fr = clean.match(/^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})$/);
  if (!iso && !fr) return null;
  const [y, m, d] = iso ? iso.slice(1).map(Number) : [Number(fr![3]), Number(fr![2]), Number(fr![1])];
  if (y < 2006 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d
    ? date.toISOString().slice(0, 10) : null;
}

function classesExplicites(t: string, label: string): string[] {
  const out = new Set<string>();
  const lignes = t.split(/\r?\n/);
  const re = new RegExp(`(?<![a-zà-ÿ])(?:${label})[ \\t]*(?:[:=–-][ \\t]*)?([A-G])(?=$|[^a-zà-ÿ])`, 'gi');
  const labelSeul = new RegExp(`^(?:${label})[ \\t]*:?$`, 'i');
  const suiteAmbigue = /^[ \t]*(?:(?:[,;/–-]|ou|à|et)?[ \t]*[A-G](?:$|[^a-zà-ÿ]))/i;
  for (let i = 0; i < lignes.length; i++) {
    const ligne = lignes[i].trim();
    // Une échelle (A à G, A B C...) n'est pas une étiquette sélectionnée.
    for (const m of ligne.matchAll(re)) {
      if (/^[a-g]$/.test(m[1]) && /^\s+\p{L}/u.test(ligne.slice(m.index! + m[0].length))) continue;
      if (suiteAmbigue.test(ligne.slice(m.index! + m[0].length))) continue;
      if (/^[A-G]$/i.test(lignes[i + 1]?.trim() ?? '')) continue;
      out.add(m[1].toUpperCase());
    }
    if (labelSeul.test(ligne) && /^[A-G]$/i.test(lignes[i + 1]?.trim() ?? '')
      && !/^[A-G](?:\s|$)/i.test(lignes[i + 2]?.trim() ?? '')) {
      out.add(lignes[i + 1].trim().toUpperCase());
    }
  }
  return [...out];
}

export function lireEnergie(texte: string): Pick<Annonce, 'dpe' | 'ges' | 'kwh' | 'co2' | 'dateDpe' | 'conflitsDpe'> {
  const t = isolerTexteAnnonce(texte).texte.replace(/[\u00a0\u202f]/g, ' ');
  const labels = t
    .replace(/\bDPE\s*[/|]\s*GES\s*[:=]?\s*([A-G])\s*[/|]\s*([A-G])\b(?!\s*[/|]\s*[A-G]\b)/gi, 'DPE $1 · GES $2')
    .replace(/\b(DPE|GES)\s*[:=]?\s*(?:classe|lettre|étiquette)\s*[:=]?\s*([A-G])\b/gi, '$1 $2')
    .replace(/\b([A-G])\s*\((DPE|GES)\)/g, '$2 $1');
  const dpe = classesExplicites(labels, 'DPE|classe (?:énergie|energie|énergétique|energetique)|étiquette (?:énergie|energie|énergétique|energetique|DPE)|diagnostic de performance énergétique');
  const ges = classesExplicites(labels, 'GES|classe (?:climat|GES)|étiquette (?:climat|GES)|émissions? de gaz à effet de serre');
  // Seules des valeurs suivies des unités par m² (jamais un coût annuel ni une consommation totale).
  // Les plages de valeurs sont ignorées ; plusieurs valeurs distinctes nécessitent une correction.
  const valeurs = (pattern: RegExp) => [...new Set([...t.matchAll(pattern)]
    .filter(m => !/(?:entre\s+\d+(?:[.,]\d+)?\s+et|de\s+\d+\s+à)\s*$/i.test(t.slice(Math.max(0, m.index! - 40), m.index!)))
    .filter(m => !/énergie finale\s*[:=]?\s*$/i.test(t.slice(Math.max(0, m.index! - 30), m.index!)))
    .filter(m => !/(?:\d\s*(?:à|[-–—])\s*)$/i.test(t.slice(Math.max(0, m.index! - 18), m.index!)))
    .map(m => nombre(m[1])).filter(n => Number.isFinite(n) && n >= 0))];
  const kwh = valeurs(/(?<![\d.,])(\d{1,3}(?:[ .]\d{3})*(?:[.,]\d+)?|\d{4,}(?:[.,]\d+)?)\s*kwh\s*(?:(?:ep|\(ep\))\s*)?(?:\/|par\s+)\s*m[²2](?:\s*\/?\s*an)?/gi);
  const co2 = valeurs(/(?<![\d.,])(\d{1,3}(?:[ .]\d{3})*(?:[.,]\d+)?|\d{4,}(?:[.,]\d+)?)\s*kg\s*(?:[ée]q\.?\s*)?co[₂2]\s*(?:éq\.?\s*|eq\.?\s*)?(?:\/|par\s+)\s*m[²2](?:\s*\/?\s*an)?/gi);
  const dates = [...new Set([...t.matchAll(/\b(?:date (?:(?:de réalisation|d['’]établissement) (?:du diagnostic(?: énergétique| de performance énergétique)?|du DPE)|du diagnostic(?: énergétique| de performance énergétique)?|du DPE)|DPE (?:du|réalisé|établi|effectué)(?: le)?|diagnostic (?:réalisé|établi)(?: le)?)\s*[:=]?\s*(\d{1,2}[/.\-]\d{1,2}[/.\-]\d{4}|\d{4}-\d{2}-\d{2})\b/gi)]
    .map(m => dateDpeISO(m[1])).filter((v): v is string => !!v))];
  const conflitsDpe = ([[dpe,'Classe énergie'], [ges,'Classe climat'], [kwh,'Consommation'], [co2,'Émissions'], [dates,'Date du DPE']] as const)
    .filter(([items]) => items.length > 1).map(([,label]) => label);
  return { dpe: dpe.length === 1 ? dpe[0] : null, ges: ges.length === 1 ? ges[0] : null,
    kwh: kwh.length === 1 ? kwh[0] : null, co2: co2.length === 1 ? co2[0] : null,
    dateDpe: dates.length === 1 ? dates[0] : null, conflitsDpe };
}

export function adresseComplete(s: string): boolean {
  // Format BAN courant : numéro, voie, code postal, commune.
  return /^\s*\d{1,5}\s*(?:bis|ter|quater)?\s+\p{L}[^\n]{2,100}\s+\d{5}\s+\p{L}[\p{L}'’ -]{1,60}\s*$/iu.test(s);
}

export function nettoyerTexte(s: string): string {
  return isolerTexteAnnonce(s).texte.replace(/\b[\w.%+-]+@[\w.-]+\.[a-z]{2,}\b/gi, '[email retiré]')
    .replace(/(?<!\d)(?:(?:\+33|0033)\s*|0)[1-9](?:[ .-]?\d{2}){4}(?!\d)/g, '[téléphone retiré]')
    .replace(/https?:\/\/[^\s]+/gi, '[lien retiré]').slice(0, 6000);
}
