// Lecture des fichiers officiels DVF géolocalisés (un fichier CSV par commune et par année),
// regroupement par vente et statistiques. Calculs purs, sans réseau.
import type { LngLat } from './geometry';

export type TypeBien = 'maison' | 'appartement' | 'terrain' | 'local' | 'autre';
export type Vente = {
  id: string; date: string; nature: string; valeur: number | null; type: TypeBien;
  surface: number | null; pieces: number | null; terrain: number | null; terrainABatir: boolean; lots: number;
  prixM2: number | null; adresse: string; commune: string; parcelles: string[];
  lon: number | null; lat: number | null; distance: number;
};
export type StatType = {
  nombre: number; medianeM2: number; bas: number; haut: number;
  parAnnee: Record<string, { nombre: number; medianeM2: number }>;
};
export type Stats = Partial<Record<'maison' | 'appartement' | 'terrain', StatType>>;
export type Ligne = Record<string, string>;

const COLONNES = ['id_mutation', 'date_mutation', 'nature_mutation', 'valeur_fonciere', 'id_parcelle', 'type_local',
  'surface_reelle_bati', 'nombre_pieces_principales', 'surface_terrain', 'longitude', 'latitude'];

const num = (v: string | undefined) => {
  const n = Number(v);
  return v == null || v.trim() === '' || !Number.isFinite(n) ? null : n;
};

function champs(ligne: string): string[] {
  if (!ligne.includes('"')) return ligne.split(',');
  const out: string[] = [];
  let champ = '', cite = false;
  for (let i = 0; i < ligne.length; i++) {
    const c = ligne[i];
    if (cite) {
      if (c !== '"') champ += c;
      else if (ligne[i + 1] === '"') { champ += '"'; i++; }
      else cite = false;
    } else if (c === '"') cite = true;
    else if (c === ',') { out.push(champ); champ = ''; }
    else champ += c;
  }
  out.push(champ);
  return out;
}

export function distanceM(a: LngLat, b: LngLat): number {
  const rad = Math.PI / 180, dLat = (b[1] - a[1]) * rad, dLon = (b[0] - a[0]) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
}

/**
 * Toutes les lignes des ventes dont au moins une parcelle est dans le rayon.
 * Les autres lignes ne sont pas découpées en champs : une grande ville compte des dizaines de milliers de lignes.
 */
export function lignesAutour(csv: string, point: LngLat, rayon: number): Ligne[] {
  let fin = csv.indexOf('\n');
  if (fin < 0) fin = csv.length;
  const noms = csv.slice(0, fin).replace(/^\uFEFF/, '').trim().split(',');
  // Un format modifié est signalé, jamais lu comme « aucune vente ».
  if (COLONNES.some((c) => !noms.includes(c)) || noms[0] !== 'id_mutation' || noms.at(-2) !== 'longitude' || noms.at(-1) !== 'latitude')
    throw new Error('Format du fichier des ventes inattendu');
  const dLat = rayon / 110540, dLon = rayon / (111320 * Math.cos((point[1] * Math.PI) / 180));
  const debut = fin + 1;
  const parcourir = (f: (ligne: string, id: string) => void) => {
    for (let i = debut; i < csv.length;) {
      let j = csv.indexOf('\n', i);
      if (j < 0) j = csv.length;
      const ligne = csv.slice(i, csv[j - 1] === '\r' ? j - 1 : j);
      i = j + 1;
      const v = ligne.indexOf(',');
      if (v > 0) f(ligne, ligne.slice(0, v));
    }
  };
  const ids = new Set<string>();
  parcourir((ligne, id) => {
    if (ids.has(id)) return;
    const a = ligne.lastIndexOf(','), b = ligne.lastIndexOf(',', a - 1);
    const lat = num(ligne.slice(a + 1)), lon = num(ligne.slice(b + 1, a));
    if (lon == null || lat == null || Math.abs(lat - point[1]) > dLat || Math.abs(lon - point[0]) > dLon) return;
    if (distanceM(point, [lon, lat]) <= rayon) ids.add(id);
  });
  const out: Ligne[] = [];
  if (ids.size) parcourir((ligne, id) => {
    if (!ids.has(id)) return;
    const c = champs(ligne);
    if (c.length !== noms.length) return;
    out.push(Object.fromEntries(noms.map((n, k) => [n, c[k]])));
  });
  return out;
}

/** Une vente = plusieurs lignes : locaux, natures de terrain, parcelles. */
export function regrouper(lignes: Ligne[], point: LngLat): Vente[] {
  const parVente = new Map<string, Ligne[]>();
  for (const l of lignes) {
    if (!l.id_mutation) continue;
    const g = parVente.get(l.id_mutation);
    if (g) g.push(l); else parVente.set(l.id_mutation, [l]);
  }
  const out: Vente[] = [];
  const deja = new Map<string, number>();
  for (const groupe of parVente.values()) {
    const p = groupe[0];
    const locaux = new Map<string, { type: string; surface: number | null; pieces: number | null }>();
    const terrains = new Map<string, number>();
    const parcelles = new Set<string>();
    let terrainABatir = false, lon: number | null = null, lat: number | null = null, distance = Infinity;
    for (const l of groupe) {
      if (l.id_parcelle) parcelles.add(l.id_parcelle);
      const x = num(l.longitude), y = num(l.latitude);
      if (x != null && y != null) {
        const d = distanceM(point, [x, y]);
        if (d < distance) { distance = d; lon = x; lat = y; }
      }
      if (l.type_local) locaux.set([l.id_parcelle, l.type_local, l.surface_reelle_bati, l.nombre_pieces_principales, l.lot1_numero].join('|'),
        { type: l.type_local, surface: num(l.surface_reelle_bati), pieces: num(l.nombre_pieces_principales) });
      if (l.code_nature_culture) {
        terrains.set([l.id_parcelle, l.code_nature_culture, l.code_nature_culture_speciale].join('|'), num(l.surface_terrain) ?? 0);
        if (l.code_nature_culture === 'AB') terrainABatir = true;
      }
    }
    const liste = [...locaux.values()];
    const maisons = liste.filter((x) => x.type === 'Maison');
    const apparts = liste.filter((x) => x.type === 'Appartement');
    const commerces = liste.filter((x) => x.type.startsWith('Local'));
    const terrain = [...terrains.values()].reduce((a, b) => a + b, 0);
    const valeur = num(p.valeur_fonciere);
    const principaux = maisons.length ? maisons : apparts.length ? apparts : commerces;
    const type: TypeBien = maisons.length ? 'maison' : apparts.length ? 'appartement' : commerces.length ? 'local'
      : terrain > 0 && !liste.length ? 'terrain' : 'autre';
    const surface = principaux.reduce((a, b) => a + (b.surface ?? 0), 0) || null;
    const lots = maisons.length + apparts.length + commerces.length;
    // Prix au m² seulement pour un seul bien principal, sinon il serait faussé.
    let prixM2: number | null = null;
    if (valeur && lots === 1 && surface && (type === 'maison' || type === 'appartement')) prixM2 = valeur / surface;
    if (valeur && type === 'terrain') prixM2 = valeur / terrain;
    if (p.nature_mutation !== 'Vente' || (prixM2 != null && (prixM2 < 5 || prixM2 > 60000))) prixM2 = null;
    // Le numéro de vente des fichiers change à chaque publication : les alertes ont besoin d'un repère stable.
    const cle = [p.date_mutation, p.valeur_fonciere, [...parcelles].sort()[0]].join('|'), k = (deja.get(cle) ?? 0) + 1;
    deja.set(cle, k);
    out.push({
      id: k > 1 ? `${cle}#${k}` : cle, date: p.date_mutation, nature: p.nature_mutation, valeur, type, surface,
      pieces: (type === 'maison' || type === 'appartement') && principaux.length === 1 ? principaux[0].pieces : null,
      terrain: terrain || null, terrainABatir, lots, prixM2: prixM2 == null ? null : Math.round(prixM2),
      adresse: [(p.adresse_numero ?? '').replace(/\.0$/, ''), p.adresse_suffixe, p.adresse_nom_voie].filter(Boolean).join(' '),
      commune: p.nom_commune ?? '', parcelles: [...parcelles], lon, lat, distance: Math.round(distance),
    });
  }
  return out.sort((a, b) => b.date.localeCompare(a.date) || a.distance - b.distance || a.id.localeCompare(b.id));
}

const quantile = (vals: number[], q: number) => {
  const s = [...vals].sort((a, b) => a - b), pos = (s.length - 1) * q, lo = Math.floor(pos);
  return Math.round(s[lo] + (s[Math.ceil(pos)] - s[lo]) * (pos - lo));
};

export function statistiques(ventes: Vente[]): Stats {
  const stats: Stats = {};
  for (const type of ['appartement', 'maison', 'terrain'] as const) {
    const retenues = ventes.filter((v) => v.type === type && v.prixM2);
    if (!retenues.length) continue;
    const prix = retenues.map((v) => v.prixM2!);
    const parAnnee: StatType['parAnnee'] = {};
    for (const an of [...new Set(retenues.map((v) => v.date.slice(0, 4)))].sort()) {
      const l = retenues.filter((v) => v.date.startsWith(an)).map((v) => v.prixM2!);
      parAnnee[an] = { nombre: l.length, medianeM2: quantile(l, 0.5) };
    }
    stats[type] = { nombre: prix.length, medianeM2: quantile(prix, 0.5), bas: quantile(prix, 0.25), haut: quantile(prix, 0.75), parAnnee };
  }
  return stats;
}

/** Communes touchées, avec le code d'arrondissement à Paris, Lyon et Marseille (celui des fichiers DVF). */
export function communesDesSections(features: { properties?: Record<string, unknown> | null }[]): string[] {
  const out = new Set<string>();
  for (const f of features) {
    const p = f.properties ?? {};
    const dep = String(p.code_dep ?? ''), arr = String(p.code_arr ?? '');
    const insee = /^\d{3}$/.test(arr) && arr !== '000' ? dep + arr : String(p.code_insee ?? dep + String(p.code_com ?? ''));
    if (/^\d[\dAB]\d{3}$/.test(insee)) out.add(insee);
  }
  return [...out];
}
/** Le livre foncier d'Alsace-Moselle et Mayotte ne figurent pas dans DVF. */
export const horsDvf = (insee: string) => /^(57|67|68|976)/.test(insee);

/** Date la plus récente des fichiers (la date est le deuxième champ). */
export function derniereDate(csvs: string[]): string | null {
  let max = '';
  for (const csv of csvs) for (const m of csv.matchAll(/^[^,\n]+,(\d{4}-\d{2}-\d{2}),/gm)) if (m[1] > max) max = m[1];
  return max || null;
}
