// Import local d'annonces autorisées. Aucun téléchargement, aucun envoi ni
// identifiant/texte dans le résultat. Les droits doivent être établis hors code.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { lireAnnonce, isolerTexteAnnonce } from '../src/geo/annonceIndices.ts';
import { observations, suggererHabitable } from '../src/geo/indicesSurface.ts';

const digest = value => createHash('sha256').update(value).digest('hex');
const normaliser = s => s.normalize('NFKC').toLowerCase().replace(/\s+/gu, ' ').trim();
const valideSurface = n => Number.isFinite(n) && n > 0;
const texte = s => typeof s === 'string' && s.trim().length > 0 && s.length <= 30000;
const ref = s => typeof s === 'string' && s.trim().length > 0 && s.length <= 256;
const dateISO = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) &&
  Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;

// Même split que V1 : les codes postaux des trois groupes ne se chevauchent
// pas entre V1 et V2. Les données V1 brutes ne sont plus disponibles : pas
// de garantie de déduplication inter-corpus, ni fusion automatique.
export function groupe(cp) {
  if (typeof cp !== 'string' || !/^\d{5}$/.test(cp)) throw new Error('Code postal invalide');
  const hash = parseInt(digest('Parcelle360-V1-' + cp).slice(0, 8), 16) % 100;
  return hash < 20 ? 'test' : hash < 32 ? 'validation' : 'train';
}

function motif(r, manifest) {
  if (!r || typeof r !== 'object' || Array.isArray(r)) return 'schema';
  if (!ref(r.source) || !/^[a-z0-9_-]{1,60}$/.test(r.source)) return 'source';
  const s = Object.hasOwn(manifest, r.source) ? manifest[r.source] : null;
  if (!s || s.autorisee !== true || s.nature !== 'annonces' || !texte(s.justification))
    return 'autorisation_non_documentee';
  if (!ref(r.id) || !dateISO(r.dateObservation) || !/^\d{5}$/.test(r.codePostal ?? '') ||
      typeof r.codePostal !== 'string' || (r.bien != null && !ref(r.bien))) return 'schema';
  if (r.type !== 'maison') return 'type_hors_perimetre';
  if (!valideSurface(r.h) || !valideSurface(r.g) || r.h === r.g) return 'references_ambigues';
  if (!texte(r.title) || !texte(r.desc) || (r.all != null && !texte(r.all))) return 'texte_absent';
  if (r.referenceRetiree !== true) return 'reference_non_retiree';
  return null;
}

function evaluer(rows, mode) {
  const count = { n: 0, correct: 0, incorrect: 0, missing: 0, extraCorrect: 0,
    extraWrong: 0, abstentions: 0, terrainCorrect: 0, both: 0, bothSuggested: 0 };
  for (const r of rows) {
    if (mode === 'resume' && !r.all) continue;
    const t = isolerTexteAnnonce(mode === 'description' ? r.title + '\n' + r.desc : r.all).texte;
    const a = lireAnnonce(t);
    const proposed = suggererHabitable(t, a)?.valeur ?? null;
    count.n++;
    if (a.habitable === r.h) count.correct++;
    else if (a.habitable === null) {
      count.missing++;
      if (proposed === null) count.abstentions++;
    } else count.incorrect++;
    if (proposed !== null) {
      if (proposed === r.h) count.extraCorrect++;
      else count.extraWrong++;
    }
    if (a.terrain === r.g) {
      count.terrainCorrect++;
      if (a.habitable === r.h) count.both++;
      if ((a.habitable ?? proposed) === r.h) count.bothSuggested++;
    }
  }
  return count;
}

// Composantes de doublons transitives. L'identifiant de bien facultatif doit
// être un jeton de même convention entre les sources, jamais une adresse.
// Résultat privé, jamais sérialisé par la CLI. Les deux audits partagent les mêmes exclusions.
export function selectionLocale(rows, manifest, cadastral = false) {
  if (!Array.isArray(rows) || !manifest || typeof manifest !== 'object' || Array.isArray(manifest))
    throw new Error('Format de lot/manifest invalide');
  const excluded = {};
  const exclure = k => { excluded[k] = (excluded[k] ?? 0) + 1; };
  const valid = [];
  for (const r of rows) {
    const why = motif(r, manifest);
    if (why) { exclure(why); continue; }
    if (cadastral) {
      if (typeof r.idu !== 'string' || !/^(?:[0-9]{2}|2[AB])[0-9]{6}[0-9A-Z]{2}[0-9]{4}$/.test(r.idu)
        || r.insee !== r.idu.slice(0,5) || r.parcelleUnique !== true) {
        exclure('reference_cadastrale_invalide');
        continue;
      }
      const entree = [r.title,r.desc,r.all ?? ''].join(' ').toUpperCase().replace(/[^A-Z0-9]/g,'');
      if (entree.includes(r.idu)) { exclure('reference_dans_texte'); continue; }
    }
    valid.push(r);
  }
  const parents = valid.map((_, i) => i);
  function root(i) {
    while (i !== parents[i]) { parents[i] = parents[parents[i]]; i = parents[i]; }
    return i;
  }
  const keys = new Map();
  valid.forEach((r, i) => {
    const desc = normaliser(r.desc);
    const signatures = ['id:' + r.source + ':' + r.id];
    // Éviter la collision de descriptions très courtes, souvent génériques.
    if (desc.length >= 30) signatures.push('description:' + digest(desc));
    if (cadastral) signatures.push('parcelle:' + r.idu);
    if (r.bien) signatures.push('bien:' + r.bien);
    for (const key of signatures) {
      if (keys.has(key)) parents[root(i)] = root(keys.get(key));
      else keys.set(key, i);
    }
  });
  const clusters = new Map();
  valid.forEach((r, i) => {
    const k = root(i);
    if (!clusters.has(k)) clusters.set(k, []);
    clusters.get(k).push(r);
  });
  const retained = [];
  for (const cluster of clusters.values()) {
    const first = cluster[0];
    if (cluster.some(r => r.h !== first.h || r.g !== first.g || r.codePostal !== first.codePostal ||
      (cadastral && r.idu !== first.idu))) {
      excluded.doublon_contradictoire = (excluded.doublon_contradictoire ?? 0) + cluster.length;
      continue;
    }
    // Choix stable, indépendant de l'ordre du fichier ; priorité au résumé
    // disponible, à la description la plus complète puis à une clé canonique.
    cluster.sort((a, b) => Number(Boolean(b.all)) - Number(Boolean(a.all)) ||
      b.desc.length - a.desc.length ||
      digest(JSON.stringify([a.source, a.id, a.dateObservation, a.title, a.desc, a.all ?? ''])).localeCompare(
        digest(JSON.stringify([b.source, b.id, b.dateObservation, b.title, b.desc, b.all ?? '']))));
    retained.push(cluster[0]);
    for (let i = 1; i < cluster.length; i++) exclure('doublon');
  }
  return { retained, excluded };
}

export function auditerCorpus(rows, manifest) {
  const { retained, excluded } = selectionLocale(rows, manifest);
  const counts = { train: 0, validation: 0, test: 0 };
  const postcodes = { train: new Set(), validation: new Set(), test: new Set() };
  const bySource = Object.create(null);
  const test = [];
  const masks = new Map();
  for (const r of retained) {
    const split = groupe(r.codePostal);
    counts[split]++;
    postcodes[split].add(r.codePostal);
    bySource[r.source] ??= { train: 0, validation: 0, test: 0 };
    bySource[r.source][split]++;
    if (split === 'test') test.push(r);
    // Sortie agrégée, entraînement uniquement, compatible avec fit.py.
    if (split === 'train') for (const o of observations(isolerTexteAnnonce(r.title + '\n' + r.desc).texte)) {
      if (!Number.isFinite(o.value) || o.value <= 0) continue;
      const flag = o.features.reduce((mask, bit, i) => mask + bit * 2 ** i, 0).toString(16);
      const n = masks.get(flag) ?? { flags: flag, total: 0, habitable: 0, terrain: 0 };
      n.total++; n.habitable += Number(o.value === r.h); n.terrain += Number(o.value === r.g);
      masks.set(flag, n);
    }
  }
  return {
    recues: rows.length, retenues: retained.length, exclusions: excluded,
    groupes: counts,
    codesPostauxDistincts: Object.fromEntries(Object.entries(postcodes).map(([k, v]) => [k, v.size])),
    sources: bySource,
    evaluationTest: { description: evaluer(test, 'description'), resume: evaluer(test, 'resume') },
    // Les masques individuels sont potentiellement rares. Ne pas publier
    // automatiquement cette sortie : à conserver localement pour fit.py.
    masquesEntrainement: [...masks.values()].sort((a, b) => a.flags.localeCompare(b.flags)),
    limites: ['Données déclarées, pas des mesures certifiées.',
      'Aucun rapprochement cadastral ni test des menus WebView.',
      'Doublons V1-V2 impossibles à exclure sans les identifiants historiques.',
      'La référence retirée et les droits sont attestés par le fournisseur, pas vérifiés par le script.'],
  };
}

function main() {
  const [fichier, manifeste, ...rest] = process.argv.slice(2);
  if (!fichier || !manifeste || (rest.length && (rest.length !== 2 || rest[0] !== '--masques')))
    throw new Error('Usage: node benchmarks/audit-corpus.mjs lot.jsonl sources.json [--masques chemin-neuf.csv]');
  const rows = readFileSync(fichier, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/).filter(s => s.trim())
    .map((s, i) => { try { return JSON.parse(s); } catch { throw new Error('JSON invalide ligne ' + (i + 1)); } });
  const result = auditerCorpus(rows, JSON.parse(readFileSync(manifeste, 'utf8').replace(/^\uFEFF/, '')));
  // Par défaut, seulement les chiffres agrégés du lot (aucun masque rare).
  const { masquesEntrainement, ...publicStats } = result;
  if (rest.length) {
    // Refuser tout écrasement du corpus historique, même si le chemin est erroné.
    const csv = ['flags,total,habitable,terrain',
      ...masquesEntrainement.map(m => [m.flags, m.total, m.habitable, m.terrain].join(','))].join('\n') + '\n';
    writeFileSync(rest[1], csv, { flag: 'wx', mode: 0o600 });
  }
  console.log(JSON.stringify({ ...publicStats, nombreMasques: masquesEntrainement.length,
    mentionsEntrainement: masquesEntrainement.reduce((sum, r) => sum + r.total, 0) }, null, 2));
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
