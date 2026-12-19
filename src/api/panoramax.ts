// Panoramax : panoramas publics de rue, selon la couverture de leur catalogue.
// Documentation : https://docs.panoramax.fr/backend/api/api/
import { getJson, qs } from './http';
import { choisirPhotoRue, streetBounds, type PhotoRue } from '../geo/streetView';
import type { LngLat } from '../geo/geometry';
export type { PhotoRue };

const API = 'https://api.panoramax.xyz/api/search';

// Cache mémoire court : évite une nouvelle requête lorsque l'utilisateur change
// d'onglet puis revient dans la même carte. Pas de conservation durable.
const cache = new Map<string, { expiration: number; promise: Promise<PhotoRue | null> }>();
const TTL = 5 * 60 * 1000;

export async function photoVers(point: LngLat, force = false): Promise<PhotoRue | null> {
  const bbox = streetBounds(point);
  if (!bbox) return null;
  const key = point.map(n => n.toFixed(6)).join(',');
  const known = cache.get(key);
  if (!force && known && known.expiration > Date.now()) return known.promise;
  const promise = getJson<{ features: unknown }>(`${API}?${qs({ bbox, limit: 30 })}`, 12000)
    .then(data => choisirPhotoRue(data.features, point))
    .catch(error => { cache.delete(key); throw error; });
  if (cache.size >= 24) {
    const first = cache.keys().next().value;
    if (first) cache.delete(first);
  }
  cache.set(key, { expiration: Date.now() + TTL, promise });
  return promise;
}
