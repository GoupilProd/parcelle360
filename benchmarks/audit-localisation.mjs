// Validation hors ligne d'un lot maison / parcelle. Aucune sortie individuelle.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { selectionLocale } from './audit-corpus.mjs';
import { isolerTexteAnnonce, lireAnnonce } from '../src/geo/annonceIndices.ts';

export function lotCommune(insee) {
  const n = createHash('sha256').update('P360-localisation-1-' + insee).digest().readUInt32BE() % 100;
  return n < 20 ? 'test' : n < 35 ? 'validation' : 'train';
}

export function indexCadastre(dir, code) {
  if (!/^(?:[0-9]{2}|2[AB])[0-9]{3}$/.test(code)) throw Error('Code invalide');
  const raw = readFileSync(join(dir, 'cadastre-' + code + '-parcelles.json.gz'));
  const data = JSON.parse((raw[0] === 31 && raw[1] === 139 ? gunzipSync(raw) : raw).toString());
  if (!Array.isArray(data.features) || !data.features.length) throw Error('Commune vide');
  const index = new Map();
  for (const f of data.features) {
    const id = f.properties?.id;
    if (typeof id !== 'string' || !id.startsWith(code)) continue;
    const t = f.properties.contenance;
    index.set(id, index.has(id) || !Number.isFinite(t) || t <= 0 ? null : t);
  }
  if (!index.size) throw Error('Commune incorrecte');
  return index;
}

export function auditLocalisation(rows, manifest, charger, reservees) {
  const { retained, excluded } = selectionLocale(rows, manifest, true);
  const groupes = { train:0, validation:0, test:0 };
  const stats = { recues:rows.length, exclusions:excluded, groupes, admissibles:0,
    exactes:0, proches:0, deuxSurfacesLues:0, communesAdmissibles:0 };
  const exclure = (k,n=1) => { excluded[k] = (excluded[k] ?? 0) + n; };
  const communes = new Map();
  for (const r of retained) {
    if (reservees.has(r.insee)) { exclure('commune_historique'); continue; }
    if (!communes.has(r.insee)) communes.set(r.insee,[]);
    communes.get(r.insee).push(r);
  }
  for (const [code, lot] of communes) {
    let index;
    try { index = charger(code); }
    catch { exclure('cadastre_indisponible',lot.length); continue; }
    const avant = stats.admissibles;
    for (const r of lot) {
      if (!index.has(r.idu)) { exclure('parcelle_absente'); continue; }
      const t = index.get(r.idu);
      if (!Number.isFinite(t) || t <= 0) { exclure('contenance_ambigue'); continue; }
      const delta = Math.abs(t-r.g);
      if (delta > Math.max(3, r.g*.05)) { exclure('surface_a_revoir'); continue; }
      stats[delta === 0 ? 'exactes' : 'proches']++;
      const a = lireAnnonce(isolerTexteAnnonce(r.title+'\n'+r.desc).texte);
      if (a.terrain === r.g && a.habitable === r.h) stats.deuxSurfacesLues++;
      stats.admissibles++;
      groupes[lotCommune(code)]++;
    }
    if (stats.admissibles > avant) stats.communesAdmissibles++;
  }
  return stats;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [fichier, manifeste, dir] = process.argv.slice(2);
    if (!dir) throw Error();
    const texte = readFileSync(new URL('../tests/terrain.test.mjs',import.meta.url),'utf8');
    const reservees = new Set([...texte.matchAll(/['"],['"](\d{5})['"],['"]\w+['"],\d+,/g)].map(m=>m[1]));
    if (reservees.size !== 30) throw Error();
    const rows = readFileSync(fichier,'utf8').split(/\r?\n/).filter(s=>s.trim()).map(s=>JSON.parse(s));
    const sources = JSON.parse(readFileSync(manifeste,'utf8'));
    const stats = auditLocalisation(rows,sources,code=>indexCadastre(dir,code),reservees);
    console.log(JSON.stringify(stats,null,2));
    if (stats.exclusions.cadastre_indisponible) process.exitCode = 2;
  } catch {
    console.error('Audit impossible. Vérifier le lot, les sources et les communes de contrôle.');
    process.exitCode = 1;
  }
}
