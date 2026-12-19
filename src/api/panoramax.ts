// Photos de rue libres (Panoramax, projet public de l'IGN et d'OpenStreetMap France), sans compte ni clé.
// Doc : https://docs.panoramax.fr/api/api/api/
import { getJson, qs } from './http';
import type { LngLat } from '../geo/geometry';

const API = 'https://api.panoramax.xyz/api/search';

export type PhotoRue = {
  id: string;
  thumb: string;
  date: string | null; // AAAA-MM-JJ
  auteur: string | null;
  licence: string | null;
  lien: string; // visionneuse Panoramax
  distance: number; // m entre la photo et le point visé
};

type Feat = {
  id: string;
  geometry: { coordinates: LngLat };
  assets?: { thumb?: { href: string } };
  providers?: { name?: string; roles?: string[] }[];
  properties?: Record<string, any>;
};

const dist = (a: LngLat, b: LngLat) =>
  Math.hypot((a[0] - b[0]) * 111320 * Math.cos((b[1] * Math.PI) / 180), (a[1] - b[1]) * 110540);

function versPhoto(f: Feat, point: LngLat): PhotoRue | null {
  const thumb = f.assets?.thumb?.href ?? f.properties?.['geovisio:thumbnail'];
  if (!thumb) return null;
  const p = f.properties ?? {};
  return {
    id: f.id,
    thumb,
    date: typeof p.datetime === 'string' ? p.datetime.slice(0, 10) : null,
    auteur: f.providers?.find((x) => x.roles?.includes('producer'))?.name ?? null,
    licence: typeof p.license === 'string' ? p.license : null,
    lien: `https://api.panoramax.xyz/#focus=pic&pic=${f.id}`,
    distance: Math.round(dist(f.geometry.coordinates, point)),
  };
}

/** La photo la plus récente qui regarde vers le point, sinon la plus proche à moins de ~70 m. */
export async function photoVers(point: LngLat): Promise<PhotoRue | null> {
  try {
    const vise = await getJson<{ features: Feat[] }>(
      `${API}?${qs({ place_position: `${point[0]},${point[1]}`, place_distance: '3-60', limit: 1 })}`,
      12000,
    );
    const f = vise.features?.[0];
    const p = f && versPhoto(f, point);
    if (p) return p;
  } catch {
    // on tente la recherche par zone
  }
  const d = 0.0007; // ~70 m
  const [x, y] = point;
  const zone = await getJson<{ features: Feat[] }>(
    `${API}?${qs({ bbox: `${x - d * 1.5},${y - d},${x + d * 1.5},${y + d}`, limit: 20 })}`,
    12000,
  );
  const photos = (zone.features ?? []).map((f) => versPhoto(f, point)).filter((p): p is PhotoRue => !!p);
  photos.sort((a, b) => a.distance - b.distance);
  return photos[0] ?? null;
}
