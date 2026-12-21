// Retrouver la parcelle d'une annonce de vente (Leboncoin ou autre) à partir de ce qu'elle publie :
// la commune, la surface du terrain et la surface habitable. On ne lit pas le site de l'annonce :
// la personne colle le texte de l'annonce (ou saisit les chiffres), et l'appli cherche dans le cadastre
// les parcelles de la commune dont la surface correspond, puis indique le bâti recensé.
// La surface habitable n'est jamais déduite d'une emprise ou du nombre d'étages.
import { voisinsProches, type Voisin } from '../geo/voisinage';
import { planBati, type PlanBati, type Volume } from '../geo/planBati';
import { autreEmprise, type Empreinte } from '../geo/scenePhoto';
import { ordonnerVingt } from '../geo/formeParcelle';
import { avecEgalites } from '../geo/heritage';
import { associer, diagnosticsAnnonce } from './diagnosticsAnnonce';
import { comparerDiagnostic, pistesEnergie, rechercheEnergie } from '../geo/diagnosticAnnonce';
import { intersect } from '@turf/intersect';
import { feature, featureCollection } from '@turf/helpers';
import { getJson, qs } from './http';
import { parcelAt, toParcel, type Parcel } from './cadastre';
import { fixAxis, pointInGeometry } from './calques';
import { pointOnSurface, geometryAreaM2, polygonsOf, type LngLat } from '../geo/geometry';
import type { Annonce } from '../geo/annonceIndices';
import { collecter } from '../geo/pagesCadastre';
import { pointsTerrain, concordance, nombreResultats, pageComplete, type Critere, type Niveau } from '../geo/concordance';

export { lireAnnonce, type Annonce, type TypeAnnonce } from '../geo/annonceIndices';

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
  exAequo?: number;
  secondaire?: number | null;
  plan?: PlanBati | null;
  logement: { kwh:number|null; co2:number|null; dateDpe:string|null; habitable: number | null; dpe: string | null; ges: string | null } | null;
  parcel: Parcel;
  terrain: number;
  bati: number | null; // emprise au sol des bâtiments dans la parcelle
  hauteurMax: number | null;
  distance: number | null; // non calculée : aucun point supposé utilisé
  score: number; // classement multicritère interne, pas une probabilité
  niveau: Niveau;
  criteres: Critere[];
  raisons: string[];
};

type Feat = { geometry: GeoJSON.Geometry | null; properties: Record<string, any> };

async function parcellesDeSurface(codeInsee:string, min:number, max:number) {
  return collecter(min,max,(min+max)/2,async (debut,fin,offset)=>{
    const limit=750;
    const data = await getJson<{ features: Feat[]; numberMatched?: number | string }>(
      `https://data.geopf.fr/wfs/ows?${qs({
        SERVICE: 'WFS',
        VERSION: '2.0.0',
        REQUEST: 'GetFeature',
        TYPENAMES: 'CADASTRALPARCELS.PARCELLAIRE_EXPRESS:parcelle',
        OUTPUTFORMAT: 'application/json',
        SRSNAME: 'CRS:84',
        COUNT: limit, STARTINDEX: offset || undefined,
        CQL_FILTER: `code_insee='${codeInsee.replace(/[^0-9AB]/gi, '')}' AND contenance BETWEEN ${debut} AND ${fin}`,
      })}`,
      30000,
    );
    const out: Parcel[] = [];
    if (!Array.isArray(data.features)) throw new Error('Réponse cadastrale invalide');
    const ids = new Set<string>();
    for (const f of data.features) {
      if (!f.geometry) continue;
      const g = fixAxis(f.geometry);
      if (g.type !== 'Polygon' && g.type !== 'MultiPolygon') continue;
      const parcel = toParcel({ geometry: g, properties: f.properties });
      if (ids.has(parcel.idu)) continue;
      ids.add(parcel.idu);
      out.push(parcel);
    }
    const total=nombreResultats(data.numberMatched);
    return {lots:out,brut:data.features.length,
      fin:total==null ? data.features.length<limit : offset+data.features.length>=total};
  });
}

function bbox(g: GeoJSON.Geometry): [number, number, number, number] {
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
  for (const poly of polygonsOf(g)) for (const [x, y] of poly[0]) {
    w = Math.min(w, x); e = Math.max(e, x); s = Math.min(s, y); n = Math.max(n, y);
  }
  return [w, s, e, n];
}

async function batiDe(parcel: Parcel): Promise<{ plan:PlanBati|null; secondaire: number | null; bati: number; principale: number | null; hauteur: number | null }> {
  const [w, s, e, n] = bbox(parcel.geometry);
  const data = await getJson<{ features: Feat[]; numberMatched?: number | string }>(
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
  if (!Array.isArray(data.features) || !pageComplete(data.numberMatched, data.features.length, 200)) {
    throw new Error('Données de bâtiments incomplètes');
  }
  const pf = feature(parcel.geometry);
  let bati = 0;
  const maisons: number[] = [];
  const empreintes: Empreinte[] = [];
  const volumes: Volume[] = [];
  let hauteur: number | null = null;
  for (const f of data.features ?? []) {
    if (!f.geometry) throw new Error('Bâtiment sans géométrie');
    const g = fixAxis(f.geometry);
    if (g.type !== 'Polygon' && g.type !== 'MultiPolygon') throw new Error('Géométrie de bâtiment invalide');
    try {
      const inter = intersect(featureCollection([pf, feature(g)]));
      if (!inter) continue;
      const a = geometryAreaM2(inter.geometry);
      if (!Number.isFinite(a)) throw new Error('Surface indisponible');
      if (a < 4) continue;
      bati += a;
      const residentiel = /^résidentiel$/i.test(f.properties?.usage_1);
      if (a >= .9 * geometryAreaM2(g)) {
        if (residentiel && a >= 15) maisons.push(a);
        if (a >= 6) volumes.push({geometry:g, surface:a, usage:f.properties?.usage_1, toit:f.properties?.materiaux_de_la_toiture});
        if (a >= 6) empreintes.push({ surface:a, residentiel, boite:bbox(g) });
      }
      const h = f.properties?.hauteur;
      if (typeof h === 'number' && h > 0 && a > 20) hauteur = Math.max(hauteur ?? 0, h);
    } catch {
      throw new Error('Intersection de bâtiment invalide');
    }
  }
  const plan=planBati(volumes);
  if (plan) {
    const maison=volumes.find(v=>/^résidentiel$/i.test(v.usage) && v.surface>=15);
    if (maison) plan.cible=pointOnSurface(maison.geometry) ?? undefined;
  }
  return { bati, hauteur, plan, secondaire: autreEmprise(empreintes), principale: maisons.length === 1 ? maisons[0] : null };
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

export type Recherche = {
  candidats: Candidate[];
  total: number | null;
  chargees: number;
  examinees: number;
  batiDisponibles: number;
  diagnostics: string | null;
  complete: boolean;
  tolerance: number;
};

/**
 * Cherche les parcelles de la commune dont la surface est proche du terrain annoncé,
 * puis compare le terrain, le bâti et les diagnostics disponibles.
 */
export async function chercherParcelles(
  codeInsee: string,
  a: Annonce,
  tolerance: number,
  onProgress?: (done: number, total: number) => void,
  _centre?: LngLat | null,
): Promise<Recherche> {
  if (!a.terrain && !rechercheEnergie(a)) throw new Error('Critères insuffisants');
  const marge = Math.max(3, (a.terrain ?? 0) * tolerance);
  const verifier = a.type === 'maison' && [a.habitable,a.dpe,a.ges,a.kwh,a.co2,a.dateDpe].some(v => v != null);
  const [lot, donnees] = await Promise.all([
    a.terrain ? parcellesDeSurface(codeInsee, a.terrain - marge, a.terrain + marge)
      .catch(() => null) : null,
    verifier ? diagnosticsAnnonce(codeInsee).catch(() => null) : null,
  ]);
  if (!lot && !donnees) throw new Error('Services indisponibles');
  const pool = new Map((lot?.parcelles ?? []).map(p => [p.idu,p]));
  const liste = donnees?.liste ?? [];
  const pistes = pistesEnergie(a, liste);
  const initiales = [...pool.values()];
  const dehors = pistes.filter(d => !initiales.some(p => pointInGeometry(d.point,p.geometry)));
  const ajouts = await parLots(dehors.slice(0,12), 3, async d => {
    const p = await parcelAt(d.point);
    return p && p.codeInsee === codeInsee && pointInGeometry(d.point,p.geometry) ? p : null;
  });
  for (const p of ajouts) if (p) pool.set(p.idu,p);
  const toutes = [...pool.values()];
  const liens = associer(liste, toutes, donnees?.partiel ? null : a.dateDpe);
  const pretri = (p: Parcel) => {
    const ecart = a.terrain && p.contenance ? Math.abs(p.contenance - a.terrain) : Infinity;
    return comparerDiagnostic(a,liens.get(p.idu) ?? null).points + pointsTerrain(ecart/marge, a.type === 'maison');
  };
  // Réserver des places pour les contenances exactes malgré un diagnostic
  // différent (ancien logement ou point d’adresse voisin).
  const exactes = toutes.filter(p=>a.terrain && p.contenance===Math.round(a.terrain))
    .sort((x,y)=>pretri(y)-pretri(x)).slice(0,30);
  const tries = toutes.map(p => ({p,score:pretri(p)})).sort((x,y)=>y.score-x.score);
  const proches = [...new Set([...exactes,...tries.map(x=>x.p)])].slice(0,60);
  let done = 0;
  const batis = await parLots(proches, 6, async (p) => {
    try { return await batiDe(p); }
    finally { onProgress?.(++done, proches.length); }
  });


  let utilises = 0;
  const candidats: Candidate[] = proches.map((p, k) => {
    const officielle = p.contenance !== null && Number.isFinite(p.contenance) && p.contenance > 0;
    const terrain = officielle ? p.contenance! : geometryAreaM2(p.geometry);
    const b = batis[k];
    const d = liens.get(p.idu);
    const diagnostic = comparerDiagnostic(a, d ?? null);
    if (diagnostic.criteres.length) utilises++;
    const comparaison = concordance({
      principale: b?.principale, emprise: a.emprise, diagnostic,
      terrain, terrainAnnonce: a.terrain, tolerance, type: a.type,
      bati: b?.bati ?? null, habitable: a.habitable, contenanceOfficielle: officielle,
    });
    if (verifier && !diagnostic.criteres.length) comparaison.criteres.push({
      nom: 'Diagnostic ADEME', etat: 'inconnu', detail: d === null ? 'Plusieurs diagnostics possibles.' : 'Aucun diagnostic comparable trouvé.',
    });
    return { logement: d ? { kwh:d.kwh, co2:d.co2, dateDpe:d.dateDpe, habitable: d.habitable, dpe: d.dpe, ges: d.ges } : null, parcel: p, terrain, plan:b?.plan ?? null, secondaire: b?.secondaire ?? null, bati: b?.bati ?? null, hauteurMax: b?.hauteur ?? null, distance: null, ...comparaison };
  });
  // Appliquer tous les critères avant la limite des 20 résultats.
  candidats.sort((x, y) => y.score - x.score || x.parcel.idu.localeCompare(y.parcel.idu));
  return {
    diagnostics: a.terrain && !lot ? 'Recherche par surface indisponible. Seules les pistes énergétiques sont examinées.' : !verifier ? null : !donnees ? 'ADEME indisponible. Tri selon le terrain et le bâti.' :
      'Diagnostic comparable pour ' + utilises + ' parcelle(s) sur ' + proches.length + '. ' +
      (donnees.partiel ? 'Données ADEME partielles. ' : '') +
      'Un point d’adresse dans le contour reste un indice à vérifier.',
    candidats: ordonnerVingt(avecEgalites(candidats), a.type, a.terrain),
    total: toutes.length,
    chargees: toutes.length,
    examinees: proches.length,
    batiDisponibles: batis.filter(b => b !== null).length,
    complete: (!a.terrain || !!lot?.complete) && proches.length === toutes.length && batis.every(b => b !== null)
      && (!verifier || (!!donnees && !donnees.partiel)) && dehors.length <= 12 && ajouts.every(Boolean),
    tolerance,
  };
}

// Requête séparée et facultative. Une couverture incomplète ne change jamais le calcul cadastral.
export async function batimentsVoisins(cible:LngLat,parcel:Parcel,signal:AbortSignal) {
  const [x,y]=cible,dx=40/(111320*Math.cos(y*Math.PI/180)),dy=40/110540;
  const data=await getJson<{features:(Feat & {id?:string})[];numberMatched?:number|string}>(
    'https://data.geopf.fr/wfs/ows?'+qs({
      SERVICE:'WFS',VERSION:'2.0.0',REQUEST:'GetFeature',TYPENAMES:'BDTOPO_V3:batiment',
      OUTPUTFORMAT:'application/json',SRSNAME:'CRS:84',BBOX:[x-dx,y-dy,x+dx,y+dy,'CRS:84'].join(','),COUNT:200,
    }),10000,signal);
  if (!Array.isArray(data.features) || !pageComplete(data.numberMatched,data.features.length,200)) return null;
  const terrain=feature(parcel.geometry);
  const voisins:Voisin[]=[];
  for (const f of data.features) {
    if (!f.geometry) continue;
    const g=fixAxis(f.geometry);
    if (g.type!=='Polygon' && g.type!=='MultiPolygon') continue;
    const surface=geometryAreaM2(g);
    if (!Number.isFinite(surface) || surface<12 || intersect(featureCollection([terrain,feature(g)]))) continue;
    const point=pointOnSurface(g);
    if (!point) continue;
    const h=f.properties?.hauteur;
    voisins.push({id:String(f.properties?.cleabs || f.id || point.join(',')),point,
      usage:String(f.properties?.usage_1 ?? ''),hauteur:typeof h==='number' && Number.isFinite(h)?h:null});
  }
  return voisinsProches(cible,voisins);
}
