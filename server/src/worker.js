// Serveur de données parcelle360 (Cloudflare Worker).
//
// GET /v1/ventes?lon=..&lat=..&rayon=500&depuis=2021
//   Ventes immobilières (DVF, DGFiP) autour d'un point, regroupées par vente,
//   avec le prix au m² (médiane, quartiles, évolution par année) par type de bien.
//
// Les ventes sont lues par section cadastrale sur le service public de l'application
// « Demandes de valeurs foncières » d'Etalab, résumées puis mises en cache un jour.
// Aucune donnée nominative n'existe dans DVF ; les réponses ne doivent pas être
// indexées par les moteurs de recherche (conditions de réutilisation DVF).

import { streetViewRoute } from './streetview.js';

const DVF = 'https://app.dvf.etalab.gouv.fr/api/mutations3';
const APICARTO = 'https://apicarto.ign.fr/api/cadastre/division';
const DAY = 86400;
const MAX_SECTIONS = 12;

const HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Access-Control-Allow-Origin': '*',
  'X-Robots-Tag': 'noindex, nofollow',
};

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    try {
      if (url.pathname === '/' || url.pathname === '/v1') {
        return json({ service: 'parcelle360', routes: ['/v1/ventes?lon=&lat=&rayon=&depuis='] });
      }
      if (url.pathname === '/robots.txt') {
        return new Response('User-agent: *\nDisallow: /\n', { headers: { 'Content-Type': 'text/plain' } });
      }
      if (url.pathname === '/v1/street-view/config' || url.pathname === '/v1/street-view') return streetViewRoute(request, env);
      if (url.pathname === '/v1/ventes') return await ventes(url, ctx);
      return json({ erreur: 'Route inconnue' }, 404);
    } catch (e) {
      return json({ erreur: e instanceof Error ? e.message : 'Erreur' }, 502);
    }
  },
};

function json(body, status = 200, extra = {}) {
  return new Response(JSON.stringify(body), { status, headers: { ...HEADERS, ...extra } });
}

async function ventes(url, ctx) {
  const lon = Number(url.searchParams.get('lon'));
  const lat = Number(url.searchParams.get('lat'));
  const rayon = Math.min(Math.max(Number(url.searchParams.get('rayon') ?? 500) || 500, 50), 1500);
  const depuis = Number(url.searchParams.get('depuis') ?? 0) || 0;
  if (!url.searchParams.get('lon')?.trim() || !url.searchParams.get('lat')?.trim() || !Number.isFinite(lon) || !Number.isFinite(lat) || lon < -63 || lon > 56 || lat < -22 || lat > 52) {
    return json({ erreur: 'Paramètres lon et lat requis (France)' }, 400);
  }

  const sections = await sectionsAround(lon, lat, rayon);
  const selected = sections.slice(0, MAX_SECTIONS);
  const parts = await Promise.allSettled(selected.map((s) => sectionSales(s, ctx)));
  const successful = parts.filter(p => p.status === 'fulfilled');
  if (selected.length && !successful.length) throw new Error('Données DVF indisponibles');
  const all = successful.flatMap(p => p.value);
  const couverture = {
    sectionsTrouvees: sections.length,
    sectionsConsultees: successful.length,
    sectionsEchec: selected.length - successful.length,
    complete: sections.length > 0 && successful.length === sections.length,
  };

  const nearby = [];
  for (const v of all) {
    if (depuis && Number(v.date.slice(0, 4)) < depuis) continue;
    if (!Number.isFinite(v.lon) || !Number.isFinite(v.lat)) continue;
    const d = distance(lon, lat, v.lon, v.lat);
    if (d > rayon) continue;
    nearby.push({ ...v, distance: Math.round(d) });
  }
  const uniques = deduplicate(nearby);
  // Même mutation, même ordre pour toutes les pages.
  uniques.sort((a, b) => b.date.localeCompare(a.date) || a.distance - b.distance || String(a.id).localeCompare(String(b.id)));
  const ventes = uniques.filter(v => matchesFilters(v, url.searchParams));
  const page = paginate(ventes, url.searchParams);

  const stats = {};
  for (const type of ['appartement', 'maison', 'terrain']) {
    const vals = ventes.filter((v) => v.type === type && v.prixM2).map((v) => v.prixM2);
    if (!vals.length) continue;
    const parAnnee = {};
    for (const v of ventes) {
      if (v.type !== type || !v.prixM2) continue;
      (parAnnee[v.date.slice(0, 4)] ??= []).push(v.prixM2);
    }
    stats[type] = {
      nombre: vals.length,
      medianeM2: Math.round(quantile(vals, 0.5)),
      bas: Math.round(quantile(vals, 0.25)),
      haut: Math.round(quantile(vals, 0.75)),
      parAnnee: Object.fromEntries(
        Object.entries(parAnnee)
          .sort()
          .map(([an, l]) => [an, { nombre: l.length, medianeM2: Math.round(quantile(l, 0.5)) }]),
      ),
    };
  }

  return json(
    {
      centre: [lon, lat],
      rayon,
      sections: sections.map((s) => s.code),
      nombre: ventes.length,
      stats,
      ventes: page.ventes,
      page: page.info,
      couverture,
      source: 'DVF (DGFiP) via app.dvf.etalab.gouv.fr',
    },
    200,
    { 'Cache-Control': couverture.complete ? 'public, max-age=3600' : 'no-store' },
  );
}

/** Sections cadastrales qui touchent un cercle autour du point. */
async function sectionsAround(lon, lat, rayon) {
  const pts = [];
  for (let i = 0; i <= 16; i++) {
    const a = (i % 16) * (Math.PI / 8);
    pts.push([lon + (rayon * Math.cos(a)) / (111320 * Math.cos((lat * Math.PI) / 180)), lat + (rayon * Math.sin(a)) / 110540]);
  }
  const geom = JSON.stringify({ type: 'Polygon', coordinates: [pts] });
  const res = await fetch(`${APICARTO}?geom=${encodeURIComponent(geom)}`, { cf: { cacheTtl: DAY, cacheEverything: true } });
  if (!res.ok) throw new Error(`Cadastre indisponible (${res.status})`);
  const data = await res.json();
  if (!Array.isArray(data?.features)) throw new Error('Réponse cadastrale invalide');
  const seen = new Map();
  for (const f of data.features) {
    const p = f.properties ?? {};
    const insee = p.code_insee ?? `${p.code_dep}${p.code_com}`;
    if (!/^(?:[0-9]{5}|2[AB][0-9]{3})$/.test(insee) || !String(p.section ?? '').trim())
      throw new Error('Section cadastrale invalide');
    const code = `${p.com_abs ?? '000'}${String(p.section).padStart(2, '0')}`;
    seen.set(`${insee}/${code}`, { insee, code: `${insee}/${code}` });
  }
  return [...seen.values()];
}

/** Ventes résumées d'une section, en cache un jour. */
async function sectionSales(section, ctx) {
  const cache = typeof caches !== 'undefined' ? caches.default : null;
  const key = new Request(`https://cache.parcelle360.local/dvf/v3/${section.code}`);
  if (cache) {
    const hit = await cache.match(key);
    if (hit) return hit.json();
  }
  const res = await fetch(`${DVF}/${section.code}`, { cf: { cacheTtl: DAY } });
  if (!res.ok) throw new Error(`DVF indisponible (${res.status})`);
  const data = await res.json();
  if (!Array.isArray(data.mutations)) throw new Error('Réponse DVF invalide');
  const summary = summarize(data.mutations);
  if (cache) {
    const put = cache.put(key, new Response(JSON.stringify(summary), { headers: { 'Cache-Control': `public, max-age=${DAY}` } }));
    ctx?.waitUntil ? ctx.waitUntil(put) : await put;
  }
  return summary;
}

const num = (v) => {
  const n = Number(v);
  return v === null || v === undefined || v === '' || v === 'None' || v === 'nan' || !Number.isFinite(n) ? null : n;
};
const str = (v) => (v === null || v === undefined || v === 'None' || v === 'nan' ? '' : String(v));

/** Regroupe les lignes DVF par vente (une vente = plusieurs lignes : locaux, natures de terrain…). */
export function summarize(rows) {
  const byId = new Map();
  for (const r of rows) {
    const id = r.id_mutation;
    if (!id) continue;
    if (!byId.has(id)) byId.set(id, []);
    byId.get(id).push(r);
  }
  const out = [];
  for (const [id, lines] of byId) {
    const first = lines[0];
    const locaux = new Map();
    const terrains = new Map();
    const parcelles = new Set();
    let lon = null, lat = null, terrainABatir = false;
    for (const l of lines) {
      if (str(l.id_parcelle)) parcelles.add(l.id_parcelle);
      if (lon == null && num(l.longitude) != null && num(l.latitude) != null) {
        lon = num(l.longitude);
        lat = num(l.latitude);
      }
      const type = str(l.type_local);
      if (type) {
        const k = `${l.id_parcelle}|${type}|${l.surface_reelle_bati}|${l.nombre_pieces_principales}|${l.lot1_numero}`;
        locaux.set(k, { type, surface: num(l.surface_reelle_bati), pieces: num(l.nombre_pieces_principales) });
      }
      const culture = str(l.code_nature_culture);
      if (culture) {
        terrains.set(`${l.id_parcelle}|${culture}|${l.code_nature_culture_speciale}`, num(l.surface_terrain) ?? 0);
        if (culture === 'AB') terrainABatir = true; // « terrains à bâtir »
      }
    }
    const list = [...locaux.values()];
    const maisons = list.filter((x) => x.type === 'Maison');
    const apparts = list.filter((x) => x.type === 'Appartement');
    const commerces = list.filter((x) => x.type.startsWith('Local'));
    const terrainM2 = [...terrains.values()].reduce((a, b) => a + b, 0);
    const valeur = num(first.valeur_fonciere);

    let type = 'autre';
    let surface = null;
    let pieces = null;
    if (maisons.length) {
      type = 'maison';
      surface = maisons.reduce((a, b) => a + (b.surface ?? 0), 0) || null;
      pieces = maisons.length === 1 ? maisons[0].pieces : null;
    } else if (apparts.length) {
      type = 'appartement';
      surface = apparts.reduce((a, b) => a + (b.surface ?? 0), 0) || null;
      pieces = apparts.length === 1 ? apparts[0].pieces : null;
    } else if (commerces.length) {
      type = 'local';
      surface = commerces.reduce((a, b) => a + (b.surface ?? 0), 0) || null;
    } else if (terrainM2 > 0 && list.length === 0) {
      type = 'terrain';
    }
    const lots = maisons.length + apparts.length + commerces.length;
    // Prix au m² seulement quand la vente porte sur un seul bien principal (sinon il serait faussé).
    let prixM2 = null;
    if (valeur && lots === 1 && surface && (type === 'maison' || type === 'appartement')) prixM2 = valeur / surface;
    if (valeur && type === 'terrain' && terrainM2 > 0) prixM2 = valeur / terrainM2;
    if (str(first.nature_mutation) !== 'Vente') prixM2 = null;
    if (prixM2 != null && (prixM2 < 5 || prixM2 > 60000)) prixM2 = null;

    out.push({
      id,
      date: str(first.date_mutation),
      nature: str(first.nature_mutation),
      valeur,
      type,
      surface,
      pieces,
      terrain: terrainM2 || null,
      terrainABatir,
      lots,
      prixM2: prixM2 != null ? Math.round(prixM2) : null,
      adresse: [str(first.adresse_numero).replace(/\.0$/, ''), str(first.adresse_suffixe), str(first.adresse_nom_voie)]
        .filter(Boolean)
        .join(' '),
      commune: str(first.nom_commune),
      parcelles: [...parcelles],
      lon,
      lat,
    });
  }
  return out;
}

// Une mutation peut apparaître dans plusieurs sections. Ne pas compter deux
// fois sa valeur. En cas de description différente, écarter son prix au m².
export function deduplicate(ventes) {
  const map = new Map();
  for (const v of ventes) {
    if (!v.id) continue;
    const old = map.get(v.id);
    if (!old) { map.set(v.id, v); continue; }
    const nearest = old.distance <= v.distance ? old : v;
    const same = old.type === v.type && old.valeur === v.valeur && old.surface === v.surface &&
      old.terrain === v.terrain && old.lots === v.lots && old.prixM2 === v.prixM2;
    map.set(v.id, { ...nearest, parcelles: [...new Set([...old.parcelles, ...v.parcelles])],
      prixM2: same ? nearest.prixM2 : null });
  }
  return [...map.values()];
}

export function matchesFilters(v, params) {
  const type = params.get('type');
  if (type && v.type !== type) return false;
  const parcelle = params.get('parcelle');
  if (parcelle && !v.parcelles.includes(parcelle)) return false;
  const surface = type === 'terrain' ? v.terrain : v.surface;
  for (const [key, value, minimum] of [
    ['surfaceMin', surface, true], ['surfaceMax', surface, false],
    ['terrainMin', v.terrain, true], ['piecesMin', v.pieces, true], ['prixMax', v.valeur, false],
  ]) {
    if ((key === 'terrainMin' || key === 'piecesMin') && type === 'terrain') continue;
    const raw = params.get(key);
    if (raw == null || raw === '') continue;
    const target = Number(raw);
    if (!Number.isFinite(target) || target < 0 || value == null || (minimum ? value < target : value > target)) return false;
  }
  return true;
}

export function paginate(ventes, params) {
  const offset = Math.max(0, Math.min(ventes.length, Math.trunc(Number(params.get('offset')) || 0)));
  const limit = Math.max(1, Math.min(150, Math.trunc(Number(params.get('limit')) || 150)));
  const next = offset + limit;
  return { ventes: ventes.slice(offset, next), info: { offset, limit, total: ventes.length, nextOffset: next < ventes.length ? next : null } };
}

function distance(lon1, lat1, lon2, lat2) {
  const R = 6371000;
  const toRad = Math.PI / 180;
  const dLat = (lat2 - lat1) * toRad;
  const dLon = (lon2 - lon1) * toRad;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * toRad) * Math.cos(lat2 * toRad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

function quantile(vals, q) {
  const s = [...vals].sort((a, b) => a - b);
  const pos = (s.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return s[lo] + (s[hi] - s[lo]) * (pos - lo);
}

