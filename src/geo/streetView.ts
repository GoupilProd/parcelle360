// Géométrie des vues publiques. Le choix de la vue ne modifie aucun score de parcelle.
import type { LngLat } from './geometry';

export type PhotoRue = {
  id: string;
  thumb: string;
  date: string | null;
  auteur: string | null;
  licence: string | null;
  lien: string;
  distance: number;
};

export function positionValide(value: unknown): value is LngLat {
  return Array.isArray(value) && value.length === 2 &&
    typeof value[0] === 'number' && typeof value[1] === 'number' &&
    Number.isFinite(value[0]) && Number.isFinite(value[1]) &&
    Math.abs(value[0]) <= 180 && Math.abs(value[1]) < 90;
}

// Maps URLs ouvre une vue interactive dans l'application Google Maps ou le navigateur.
// Le fournisseur décide si une vue existe et quelle image afficher.
export function googleStreetViewUrl(point: LngLat): string | null {
  if (!positionValide(point)) return null;
  const [lon, lat] = point;
  return 'https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=' +
    encodeURIComponent(lat.toFixed(6) + ',' + lon.toFixed(6));
}

export function panoramaxViewerUrl(id: string): string {
  return 'https://api.panoramax.xyz/?focus=pic&pic=' + encodeURIComponent(id);
}

export const DISTANCE_MAX = 100;
export function distanceM(a: LngLat, b: LngLat): number {
  return Math.hypot((a[0] - b[0]) * 111320 * Math.cos(b[1] * Math.PI / 180), (a[1] - b[1]) * 110540);
}
export function streetBounds(point: LngLat,rayon=DISTANCE_MAX): string | null {
  if (!positionValide(point)) return null;
  const [x, y] = point;
  const dx = rayon / (111320 * Math.max(0.01, Math.cos(y * Math.PI / 180)));
  const dy = rayon / 110540;
  return [Math.max(-180, x - dx), Math.max(-90, y - dy),
    Math.min(180, x + dx), Math.min(90, y + dy)].join(',');
}

type StacImage = {
  id?: unknown;
  geometry?: { type?: string; coordinates?: unknown };
  assets?: { thumb?: { href?: unknown }; thumbnail?: { href?: unknown } };
  providers?: { name?: unknown; roles?: string[] }[];
  properties?: Record<string, unknown>;
};

function text(v: unknown): string | null { return typeof v === 'string' && v.trim() ? v.trim() : null; }

export type VueRue = PhotoRue & {
  position:LngLat;
  angle:number|null;
  champ:number|null;
  cap:number;
};

export function catalogueRue(features:unknown,point:LngLat):VueRue[] {
  if (!positionValide(point) || !Array.isArray(features)) return [];
  const result: VueRue[] = [];
  for (const raw of features) {
    if (!raw || typeof raw !== 'object') continue;
    const f = raw as StacImage;
    const coords=f.geometry?.coordinates;
    const position=Array.isArray(coords) ? coords.slice(0,2) : null;
    if (f.geometry?.type !== 'Point' || !positionValide(position) || typeof f.id !== 'string' || !f.id.trim()) continue;
    const thumb = f.assets?.thumb?.href ?? f.assets?.thumbnail?.href ?? f.properties?.['geovisio:thumbnail'];
    if (typeof thumb !== 'string' || !/^https:\/\/[^\s]+$/i.test(thumb)) continue;
    const distance = distanceM(position, point);
    if (distance > DISTANCE_MAX) continue;
    const p = f.properties ?? {};
    if (p['geovisio:visibility'] && p['geovisio:visibility']!=='anyone') continue;
    const date = text(p.datetime);
    const az=p['view:azimuth'];
    const interieur=p['pers:interior_orientation'] as {field_of_view?:unknown}|undefined;
    const fov=interieur?.field_of_view;
    const champ=typeof fov==='number' && fov>0 && fov<=360 ? fov : null;
    const cap=(Math.atan2((point[0]-position[0])*111320*Math.cos(point[1]*Math.PI/180),
      (point[1]-position[1])*110540)*180/Math.PI+360)%360;
    const angle=distance>=3 && typeof az==='number' && az>=0 && az<=360 && champ!==360
      ? Math.abs((az-cap+540)%360-180) : null;
    result.push({
      position,angle,champ,cap,
      id: f.id, thumb, date: date && /^\d{4}-\d{2}-\d{2}/.test(date) ? date.slice(0, 10) : null,
      auteur: text(Array.isArray(f.providers) ? f.providers.find(x => x && Array.isArray(x.roles) && x.roles.includes('producer'))?.name : null),
      licence: text(p.license), lien: panoramaxViewerUrl(f.id), distance: Math.round(distance),
    });
  }
  result.sort((a, b) => a.distance - b.distance || (b.date ?? '').localeCompare(a.date ?? ''));
  return result;
}

export function choisirPhotoRue(features:unknown,point:LngLat):PhotoRue|null {
  return catalogueRue(features,point)[0] ?? null;
}

function cout(v:VueRue) {
  return v.distance+(v.angle===null?(v.champ===360?9:16):v.angle*.45);
}

export function selectionRue(catalogue:VueRue[]):VueRue[] {
  const possibles=catalogue.filter(v=>v.angle===null || v.angle<=(v.champ===null?55:v.champ/2+8));
  const reste=possibles.sort((a,b)=>cout(a)-cout(b));
  const choix:VueRue[]=[];
  while (reste.length && choix.length<3) {
    const penalite=(v:VueRue)=>choix.some(a=>Math.abs((a.cap-v.cap+540)%360-180)<22)?18:0;
    reste.sort((a,b)=>cout(a)+penalite(a)-cout(b)-penalite(b));
    const v=reste.shift()!;
    if (!choix.some(a=>a.id===v.id || a.thumb===v.thumb || distanceM(a.position,v.position)<4)) choix.push(v);
  }
  return choix;
}

export function orientationRue(v:VueRue) {
  if (v.champ===360) return 'Panorama 360° · cadrage à vérifier';
  if (v.angle===null) return 'Orientation indéterminée';
  return 'Écart au point visé · '+Math.round(v.angle)+'°'+(v.champ===null?' · champ inconnu':'');
}

export type Prise<T>={photo:VueRue;scene:T;qualite:number};

// Les erreurs restent propres à chaque vue. Une seule inférence à la fois sur le téléphone.
export async function analyserVues<T>(vues:VueRue[],lecture:(v:VueRue)=>Promise<T>,
  qualite:(s:T)=>number,actif:()=>boolean,premiere?:(v:Prise<T>)=>void):Promise<Prise<T>[]> {
  const resultat:Prise<T>[]=[];
  for (const photo of vues.slice(0,3)) {
    if (!actif()) return [];
    try {
      const scene=await lecture(photo);
      if (!actif()) return [];
      const prise={photo,scene,qualite:qualite(scene)};
      resultat.push(prise);
      if (resultat.length===1) premiere?.(prise);
    } catch { /* La prochaine image peut rester exploitable. */ }
  }
  return resultat.sort((a,b)=>(cout(a.photo)-a.qualite)-(cout(b.photo)-b.qualite));
}

// Les nouvelles visionneuses affichent la carte autour d'une adresse publiée.
// Elles n'effectuent aucune recherche par image et ne garantissent pas de photo.
export function mapillaryMapUrl(point: LngLat): string | null {
  if (!positionValide(point)) return null;
  const [lon, lat] = point;
  return `https://www.mapillary.com/app/?lat=${lat.toFixed(6)}&lng=${lon.toFixed(6)}&z=17`;
}

export function kartaViewMapUrl(point: LngLat): string | null {
  if (!positionValide(point)) return null;
  const [lon, lat] = point;
  return `https://kartaview.org/map/@${lat.toFixed(6)},${lon.toFixed(6)},17z`;
}

export type StreetPreviewProvider = 'google' | 'panoramax';

// Route de la visionneuse hébergée ; pas d'URL de miniature non officielle.
export function googlePreviewUrl(base: string, point: LngLat): string | null {
  if (!positionValide(point)) return null;
  try {
    const url = new URL('/v1/street-view', base);
    if (url.protocol !== 'https:' || url.username || url.password) return null;
    const [lon, lat] = point;
    url.searchParams.set('lat', lat.toFixed(6));
    url.searchParams.set('lon', lon.toFixed(6));
    return url.href;
  } catch { return null; }
}
