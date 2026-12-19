// Retrouver la parcelle d'une annonce de vente (Leboncoin ou autre) à partir de ce qu'elle publie :
// la commune, la surface du terrain et la surface habitable. On ne lit pas le site de l'annonce :
// la personne colle le texte de l'annonce (ou saisit les chiffres), et l'appli cherche dans le cadastre
// les parcelles de la commune dont la surface correspond, puis compare leur bâti avec la surface habitable.
import intersect from '@turf/intersect';
import { feature, featureCollection } from '@turf/helpers';
import { getJson, qs } from './http';
import { toParcel, type Parcel } from './cadastre';
import { fixAxis } from './calques';
import { geometryAreaM2, pointOnSurface, polygonsOf, type LngLat } from '../geo/geometry';

export type TypeAnnonce = 'maison' | 'terrain' | 'appartement';

export type Annonce = {
  type: TypeAnnonce | null;
  terrain: number | null;
  habitable: number | null;
  pieces: number | null;
  prix: number | null;
  codePostal: string | null;
  ville: string | null;
};

const nombre = (s: string) => Number(s.replace(/[\s\u00a0\u202f.]/g, '').replace(',', '.'));

/** Lit les chiffres utiles dans un texte d'annonce collé (titre, critères, description). */
export function lireAnnonce(texte: string): Annonce {
  const t = texte.replace(/\u00a0|\u202f/g, ' ');
  const low = t.toLowerCase();
  const type: TypeAnnonce | null = /\bterrain à bâtir\b|^\s*terrain\b/.test(low)
    ? 'terrain'
    : /\bmaison\b|\bvilla\b|\bpavillon\b|\blongère\b|\blongere\b|\bfermette\b/.test(low)
      ? 'maison'
      : /\bappartement\b|\bstudio\b|\bt[1-6]\b/.test(low)
        ? 'appartement'
        : /\bterrain\b/.test(low)
          ? 'terrain'
          : null;

  const M2 = '(\\d{1,3}(?:[ .]?\\d{3})*(?:,\\d+)?)\\s*(?:m²|m2|m\\b|mètres? carrés)';
  let terrain: number | null = null;
  let habitable: number | null = null;
  const tm =
    low.match(new RegExp(`(?:surface (?:du )?terrain|terrain(?: de| d'environ| d’environ| clos| arboré| constructible)?)\\s*:?\\s*(?:de\\s*|d'environ\\s*)?${M2}`)) ??
    low.match(new RegExp(`${M2}\\s*(?:de |d'un )?(?:terrain|jardin|parcelle)`));
  if (tm) terrain = nombre(tm[1]);
  const hm =
    low.match(new RegExp(`(?:surface habitable|surface|habitable)\\s*:?\\s*(?:de\\s*)?${M2}`)) ??
    low.match(new RegExp(`${M2}\\s*habitables?`));
  if (hm && nombre(hm[1]) !== terrain) habitable = nombre(hm[1]);
  if (habitable == null) {
    // Sinon : la première surface citée qui n'est pas celle du terrain
    for (const m of low.matchAll(new RegExp(M2, 'g'))) {
      const v = nombre(m[1]);
      if (v && v !== terrain && v < 1000) {
        habitable = v;
        break;
      }
    }
  }
  if (type === 'terrain' && terrain == null && habitable != null) {
    terrain = habitable;
    habitable = null;
  }
  const pm = low.match(/(\d{1,2})\s*pi[eè]ces?/);
  const prixM = t.match(/(?:^|[^\d])(\d{1,3}(?:[ .]\d{3})+|\d{4,})\s*€/);
  const cp = t.match(/\b((?:0[1-9]|[1-8]\d|9[0-5]|2[AB])\d{3})\b/);
  // « Le Rheu 35650 » ou « 35650 Le Rheu »
  let ville: string | null = null;
  if (cp) {
    const before = t.slice(0, cp.index).match(/([A-ZÉÈÀÂÎÔÛÇ][\p{L}'’ -]{1,40})\s*$/u);
    const after = t.slice((cp.index ?? 0) + cp[0].length).match(/^\s*([A-ZÉÈÀÂÎÔÛÇ][\p{L}'’-]+(?:[ -][\p{L}'’-]+){0,4})/u);
    ville = (before?.[1] ?? after?.[1] ?? '').trim() || null;
  }
  return {
    type,
    terrain: terrain && terrain > 0 ? Math.round(terrain) : null,
    habitable: habitable && habitable > 0 ? Math.round(habitable) : null,
    pieces: pm ? Number(pm[1]) : null,
    prix: prixM ? nombre(prixM[1]) : null,
    codePostal: cp ? cp[1] : null,
    ville,
  };
}

export type Commune = { code: string; nom: string; codePostal: string };

/** Communes correspondant à « Le Rheu », « 35650 » ou « Le Rheu 35650 ». */
export async function communesPour(texte: string): Promise<Commune[]> {
  const q = texte.trim();
  if (q.length < 2) return [];
  const data = await getJson<{ features: { properties: Record<string, any> }[] }>(
    `https://data.geopf.fr/geocodage/search?${qs({ q, index: 'address', type: 'municipality', limit: 6 })}`,
  );
  const seen = new Set<string>();
  const out: Commune[] = [];
  for (const f of data.features ?? []) {
    const p = f.properties;
    if (!p.citycode || seen.has(p.citycode)) continue;
    seen.add(p.citycode);
    out.push({ code: p.citycode, nom: p.city ?? p.name, codePostal: p.postcode ?? '' });
  }
  return out;
}

export type Candidate = {
  parcel: Parcel;
  terrain: number;
  bati: number; // emprise au sol des bâtiments dans la parcelle
  hauteurMax: number | null;
  distance: number | null; // mètres jusqu'au point indiqué par l'annonce
  score: number; // 0 à 100
  raisons: string[];
};

type Feat = { geometry: GeoJSON.Geometry | null; properties: Record<string, any> };

async function parcellesDeSurface(codeInsee: string, min: number, max: number): Promise<Parcel[]> {
  const data = await getJson<{ features: Feat[]; numberMatched?: number }>(
    `https://data.geopf.fr/wfs/ows?${qs({
      SERVICE: 'WFS',
      VERSION: '2.0.0',
      REQUEST: 'GetFeature',
      TYPENAMES: 'CADASTRALPARCELS.PARCELLAIRE_EXPRESS:parcelle',
      OUTPUTFORMAT: 'application/json',
      SRSNAME: 'CRS:84',
      COUNT: 150,
      CQL_FILTER: `code_insee='${codeInsee.replace(/[^0-9AB]/gi, '')}' AND contenance BETWEEN ${Math.floor(min)} AND ${Math.ceil(max)}`,
    })}`,
    30000,
  );
  const out: Parcel[] = [];
  for (const f of data.features ?? []) {
    if (!f.geometry) continue;
    const g = fixAxis(f.geometry);
    if (g.type !== 'Polygon' && g.type !== 'MultiPolygon') continue;
    out.push(toParcel({ geometry: g, properties: f.properties }));
  }
  return out;
}

function bbox(g: GeoJSON.Geometry): [number, number, number, number] {
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
  for (const poly of polygonsOf(g)) for (const [x, y] of poly[0]) {
    w = Math.min(w, x); e = Math.max(e, x); s = Math.min(s, y); n = Math.max(n, y);
  }
  return [w, s, e, n];
}

async function batiDe(parcel: Parcel): Promise<{ bati: number; hauteur: number | null }> {
  const [w, s, e, n] = bbox(parcel.geometry);
  const data = await getJson<{ features: Feat[] }>(
    `https://data.geopf.fr/wfs/ows?${qs({
      SERVICE: 'WFS',
      VERSION: '2.0.0',
      REQUEST: 'GetFeature',
      TYPENAMES: 'BDTOPO_V3:batiment',
      OUTPUTFORMAT: 'application/json',
      SRSNAME: 'CRS:84',
      BBOX: `${w},${s},${e},${n},CRS:84`,
      COUNT: 200,
    })}`,
    20000,
  );
  const pf = feature(parcel.geometry);
  let bati = 0;
  let hauteur: number | null = null;
  for (const f of data.features ?? []) {
    if (!f.geometry) continue;
    const g = fixAxis(f.geometry);
    if (g.type !== 'Polygon' && g.type !== 'MultiPolygon') continue;
    try {
      const inter = intersect(featureCollection([pf, feature(g)]));
      if (!inter) continue;
      const a = geometryAreaM2(inter.geometry);
      if (a < 4) continue;
      bati += a;
      const h = f.properties?.hauteur;
      if (typeof h === 'number' && h > 0 && a > 20) hauteur = Math.max(hauteur ?? 0, h);
    } catch {
      // géométrie invalide
    }
  }
  return { bati, hauteur };
}

async function parLots<T, R>(items: T[], n: number, fn: (x: T) => Promise<R>): Promise<(R | null)[]> {
  const out: (R | null)[] = new Array(items.length).fill(null);
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, items.length) }, async () => {
      while (i < items.length) {
        const k = i++;
        try {
          out[k] = await fn(items[k]);
        } catch {
          out[k] = null;
        }
      }
    }),
  );
  return out;
}

export type Recherche = { candidats: Candidate[]; total: number; tolerance: number; trop: boolean };

/**
 * Cherche les parcelles de la commune dont la surface est proche du terrain annoncé,
 * puis les classe selon la ressemblance entre leur bâti et le bien annoncé.
 */
export async function chercherParcelles(
  codeInsee: string,
  a: Annonce,
  tolerance: number,
  onProgress?: (done: number, total: number) => void,
  centre?: LngLat | null,
): Promise<Recherche> {
  if (!a.terrain) throw new Error('Surface du terrain manquante');
  const marge = Math.max(3, a.terrain * tolerance);
  const parcels = await parcellesDeSurface(codeInsee, a.terrain - marge, a.terrain + marge);
  const trop = parcels.length >= 150;
  // On garde les plus proches de la surface annoncée
  const proches = parcels
    .sort((x, y) => Math.abs((x.contenance ?? 0) - a.terrain!) - Math.abs((y.contenance ?? 0) - a.terrain!))
    .slice(0, 60);
  let done = 0;
  const batis =
    a.type === 'terrain' || a.type === 'maison' || a.habitable
      ? await parLots(proches, 6, async (p) => {
          const r = await batiDe(p);
          onProgress?.(++done, proches.length);
          return r;
        })
      : proches.map(() => null);

  const candidats: Candidate[] = proches.map((p, k) => {
    const terrain = p.contenance ?? geometryAreaM2(p.geometry);
    const b = batis[k];
    const raisons: string[] = [];
    // Surface du terrain : 50 points, 0 si l'écart atteint la tolérance
    const ecart = Math.abs(terrain - a.terrain!) / a.terrain!;
    let score = 50 * Math.max(0, 1 - ecart / Math.max(tolerance, 0.001));
    if (terrain === a.terrain) raisons.push('Surface du terrain identique');
    else raisons.push(`Terrain de ${terrain.toLocaleString('fr-FR')} m² (annonce : ${a.terrain!.toLocaleString('fr-FR')} m²)`);
    if (b) {
      if (a.type === 'terrain') {
        // Terrain à bâtir : on attend peu ou pas de bâti
        if (b.bati < 15) {
          score += 50;
          raisons.push('Pas de bâtiment : cohérent avec un terrain à bâtir');
        } else raisons.push(`${Math.round(b.bati)} m² déjà bâtis`);
      } else if (a.habitable) {
        if (b.bati < 15) raisons.push('Aucun bâtiment recensé');
        else {
          // Surface habitable ≈ emprise × niveaux (1 à 3) × ~0,85
          const niveaux = b.hauteur ? Math.max(1, Math.min(4, Math.round((b.hauteur - 1) / 2.8))) : null;
          const estimations = niveaux ? [niveaux] : [1, 2];
          const best = Math.min(...estimations.map((nv) => Math.abs(b.bati * nv * 0.85 - a.habitable!) / a.habitable!));
          score += 50 * Math.max(0, 1 - best / 0.5);
          raisons.push(
            `${Math.round(b.bati)} m² au sol${niveaux ? `, environ ${niveaux} niveau${niveaux > 1 ? 'x' : ''}` : ''} (annonce : ${a.habitable} m² habitables)`,
          );
        }
      } else if (b.bati >= 15) {
        score += 25;
        raisons.push(`${Math.round(b.bati)} m² au sol`);
      }
    }
    // Point approximatif de l'annonce : simple indice, les sites floutent la position
    let distance: number | null = null;
    if (centre) {
      const pt = pointOnSurface(p.geometry);
      if (pt) {
        const dx = (pt[0] - centre[0]) * 111320 * Math.cos((centre[1] * Math.PI) / 180);
        const dy = (pt[1] - centre[1]) * 110540;
        distance = Math.round(Math.hypot(dx, dy));
        score += distance < 300 ? 10 : distance < 800 ? 5 : 0;
        raisons.push(`À ${distance >= 1000 ? `${(distance / 1000).toFixed(1).replace('.', ',')} km` : `${distance} m`} du point indiqué par l'annonce`);
      }
    }
    return { parcel: p, terrain, bati: b?.bati ?? 0, hauteurMax: b?.hauteur ?? null, distance, score: Math.min(100, Math.round(score)), raisons };
  });
  candidats.sort((x, y) => y.score - x.score);
  return { candidats: candidats.slice(0, 20), total: parcels.length, tolerance, trop };
}
