// Géométrie et liens des vues publiques de rue. Pas de reconnaissance d'image,
// ni d'orientation vers une façade, ni de modification du score d'une annonce.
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
export function streetBounds(point: LngLat): string | null {
  if (!positionValide(point)) return null;
  const [x, y] = point;
  const dx = DISTANCE_MAX / (111320 * Math.max(0.01, Math.cos(y * Math.PI / 180)));
  const dy = DISTANCE_MAX / 110540;
  return [Math.max(-180, x - dx), Math.max(-90, y - dy),
    Math.min(180, x + dx), Math.min(90, y + dy)].join(',');
}

type StacImage = {
  id?: unknown;
  geometry?: { type?: string; coordinates?: unknown };
  assets?: { thumb?: { href?: unknown }; thumbnail?: { href?: unknown } };
  providers?: Array<{ name?: unknown; roles?: string[] }>;
  properties?: Record<string, unknown>;
};

function text(v: unknown): string | null { return typeof v === 'string' && v.trim() ? v.trim() : null; }

/** Choisit une prise de vue publique proche, sans orienter la caméra vers le bien. */
export function choisirPhotoRue(features: unknown, point: LngLat): PhotoRue | null {
  if (!positionValide(point) || !Array.isArray(features)) return null;
  const result: PhotoRue[] = [];
  for (const raw of features) {
    if (!raw || typeof raw !== 'object') continue;
    const f = raw as StacImage;
    if (f.geometry?.type !== 'Point' || !positionValide(f.geometry.coordinates) || typeof f.id !== 'string' || !f.id.trim()) continue;
    const thumb = f.assets?.thumb?.href ?? f.assets?.thumbnail?.href ?? f.properties?.['geovisio:thumbnail'];
    if (typeof thumb !== 'string' || !/^https:\/\/[^\s]+$/i.test(thumb)) continue;
    const distance = distanceM(f.geometry.coordinates, point);
    if (distance > DISTANCE_MAX) continue;
    const p = f.properties ?? {};
    const date = text(p.datetime);
    result.push({
      id: f.id, thumb, date: date && /^\d{4}-\d{2}-\d{2}/.test(date) ? date.slice(0, 10) : null,
      auteur: text(Array.isArray(f.providers) ? f.providers.find(x => x && Array.isArray(x.roles) && x.roles.includes('producer'))?.name : null),
      licence: text(p.license), lien: panoramaxViewerUrl(f.id), distance: Math.round(distance),
    });
  }
  result.sort((a, b) => a.distance - b.distance || (b.date ?? '').localeCompare(a.date ?? ''));
  return result[0] ?? null;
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
