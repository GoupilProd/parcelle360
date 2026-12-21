// Panoramax : panoramas publics de rue, selon la couverture de leur catalogue.
// Documentation : https://docs.panoramax.fr/backend/api/api/
import { getJson, qs } from './http';
import { catalogueRue, selectionRue, type VueRue, streetBounds, type PhotoRue } from '../geo/streetView';
import type { LngLat } from '../geo/geometry';
export type { PhotoRue };

const API = 'https://api.panoramax.xyz/api/search';

// Cache mémoire court : évite une nouvelle requête lorsque l'utilisateur change
// d'onglet puis revient dans la même carte. Pas de conservation durable.
const cache = new Map<string, { expiration: number; promise: Promise<VueRue[]> }>();
const TTL = 5 * 60 * 1000;

async function catalogue(point:LngLat,force:boolean,rayon=100):Promise<VueRue[]> {
  const bbox = streetBounds(point,rayon);
  if (!bbox) return [];
  const key = rayon+'-'+point.map(n => n.toFixed(6)).join(',');
  const known = cache.get(key);
  if (!force && known && known.expiration > Date.now()) return known.promise;
  const promise = getJson<{ features: unknown }>(`${API}?${qs({ bbox, limit: 30 })}`, 12000)
    .then(data => catalogueRue(data.features, point))
    .catch(error => { if (cache.get(key)?.promise===promise) cache.delete(key); throw error; });
  if (cache.size >= 24) {
    const first = cache.keys().next().value;
    if (first) cache.delete(first);
  }
  cache.set(key, { expiration: Date.now() + TTL, promise });
  return promise;
}

export async function photoVers(point:LngLat,force=false):Promise<PhotoRue|null> {
  return (await catalogue(point,force))[0] ?? null;
}

export async function anglesRue(point:LngLat,force=false) {
  // La première page du catalogue large peut être saturée par une seule séquence éloignée.
  const proches=await catalogue(point,force,30).catch(()=>null);
  const premier=selectionRue(proches??[]);
  if (premier.length===3) return premier;
  try {
    const large=await catalogue(point,force);
    return selectionRue([...(proches??[]),...large]);
  } catch (error) {
    if (premier.length) return premier;
    throw error;
  }
}
