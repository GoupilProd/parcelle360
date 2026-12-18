// Service de géocodage de la Géoplateforme IGN (adresses BAN, communes, parcelles).
// Doc : https://geoservices.ign.fr/documentation/services/services-geoplateforme/geocodage
import { getJson, qs } from './http';
import type { LngLat } from '../geo/geometry';

const BASE = 'https://data.geopf.fr/geocodage';

export type Place = {
  id: string;
  label: string;
  detail: string;
  kind: 'address' | 'street' | 'municipality' | 'locality' | 'parcel';
  center: LngLat;
  citycode?: string;
};

type GeoFeature = {
  geometry: { type: 'Point'; coordinates: LngLat };
  properties: Record<string, any>;
};

const KIND_LABEL: Record<string, string> = {
  housenumber: 'Adresse',
  street: 'Rue',
  locality: 'Lieu-dit',
  municipality: 'Commune',
};

export async function searchPlaces(text: string, limit = 6): Promise<Place[]> {
  const q = text.trim();
  if (q.length < 3) return [];
  const data = await getJson<{ features: GeoFeature[] }>(
    `${BASE}/search?${qs({ q, index: 'address', limit, autocomplete: 1 })}`,
  );
  return data.features.map((f, i) => {
    const p = f.properties;
    const type: string = p.type ?? 'housenumber';
    const kind: Place['kind'] =
      type === 'municipality' ? 'municipality' : type === 'street' ? 'street' : type === 'locality' ? 'locality' : 'address';
    const dep = typeof p.postcode === 'string' ? p.postcode.slice(0, 2) : '';
    return {
      id: String(p.id ?? `${p.label}-${i}`),
      label: p.label ?? p.name ?? q,
      detail: `${KIND_LABEL[type] ?? 'Lieu'}${p.city ? ` · ${p.city}` : ''}${dep ? ` (${dep})` : ''}`,
      kind,
      center: f.geometry.coordinates,
      citycode: p.citycode,
    };
  });
}

/** Adresse la plus proche d'un point (pour titrer une parcelle). */
export async function reverseAddress(center: LngLat): Promise<{ label: string; city?: string; point: LngLat } | null> {
  try {
    const data = await getJson<{ features: GeoFeature[] }>(
      `${BASE}/reverse?${qs({ lon: center[0], lat: center[1], index: 'address', limit: 1 })}`,
    );
    const p = data.features[0]?.properties;
    if (!p) return null;
    return { label: p.name ?? p.label, city: p.city, point: data.features[0].geometry.coordinates };
  } catch {
    return null;
  }
}

/** Code INSEE d'une commune à partir de son nom ou de son code postal. */
export async function findCommune(text: string): Promise<{ citycode: string; name: string } | null> {
  const data = await getJson<{ features: GeoFeature[] }>(
    `${BASE}/search?${qs({ q: text, index: 'address', type: 'municipality', limit: 1 })}`,
  );
  const p = data.features[0]?.properties;
  return p?.citycode ? { citycode: p.citycode, name: p.city ?? p.name ?? text } : null;
}
