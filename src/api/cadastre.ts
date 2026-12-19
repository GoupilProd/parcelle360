// Parcelles cadastrales via l'API Carto de l'IGN (module cadastre, données PCI Etalab).
// Doc : https://apicarto.ign.fr/api/doc/cadastre
import { getJson, qs } from './http';
import { findCommune } from './geocode';
import type { LngLat } from '../geo/geometry';

const BASE = 'https://apicarto.ign.fr/api/cadastre';

export type Parcel = {
  idu: string; // identifiant unique, ex. 352380000AB0123
  section: string;
  numero: string;
  communeName: string;
  codeInsee: string;
  contenance: number | null; // surface cadastrale officielle (m²)
  geometry: GeoJSON.Polygon | GeoJSON.MultiPolygon;
};

type ParcelFeature = {
  geometry: GeoJSON.Polygon | GeoJSON.MultiPolygon;
  properties: Record<string, any>;
};

export function toParcel(f: ParcelFeature): Parcel {
  const p = f.properties;
  const codeInsee = p.code_insee ?? `${p.code_dep ?? ''}${p.code_com ?? ''}`;
  return {
    idu: p.idu ?? `${codeInsee}${p.com_abs ?? '000'}${p.section}${p.numero}`,
    section: String(p.section ?? '').replace(/^0+(?=[A-Z])/, ''),
    numero: String(p.numero ?? ''),
    communeName: p.nom_com ?? '',
    codeInsee,
    contenance: typeof p.contenance === 'number' ? p.contenance : p.contenance ? Number(p.contenance) : null,
    geometry: f.geometry,
  };
}

export async function parcelAt(point: LngLat): Promise<Parcel | null> {
  const geom = JSON.stringify({ type: 'Point', coordinates: point });
  const data = await getJson<{ features: ParcelFeature[] }>(`${BASE}/parcelle?${qs({ geom })}`);
  const f = data.features?.[0];
  return f ? toParcel(f) : null;
}

export async function parcelByRef(codeInsee: string, section: string, numero: string): Promise<Parcel | null> {
  const sec = section.toUpperCase().padStart(2, '0');
  const num = numero.padStart(4, '0');
  const data = await getJson<{ features: ParcelFeature[] }>(
    `${BASE}/parcelle?${qs({ code_insee: codeInsee, section: sec, numero: num })}`,
  );
  const f = data.features?.[0];
  return f ? toParcel(f) : null;
}

/**
 * Reconnaît une saisie du type « 35238 AB 123 », « Rennes AB 123 » ou « 35000 AB 0123 ».
 * Renvoie null si la saisie ne ressemble pas à une référence cadastrale.
 */
export function parseParcelQuery(text: string): { commune: string; section: string; numero: string } | null {
  const m = text.trim().match(/^(.+?)\s+([0-9]?[A-Za-z]{1,2})\s*[- ]?\s*(\d{1,4})$/);
  if (!m) return null;
  return { commune: m[1].trim(), section: m[2], numero: m[3] };
}

export async function searchParcel(text: string): Promise<Parcel | null> {
  const ref = parseParcelQuery(text);
  if (!ref) return null;
  let insee = ref.commune;
  // Un code INSEE fait 5 caractères (2A/2B pour la Corse) ; un code postal aussi, on tente les deux.
  if (/^(\d{5}|2[AB]\d{3})$/i.test(insee)) {
    const direct = await parcelByRef(insee.toUpperCase(), ref.section, ref.numero).catch(() => null);
    if (direct) return direct;
  }
  const commune = await findCommune(ref.commune);
  if (!commune) return null;
  insee = commune.citycode;
  return parcelByRef(insee, ref.section, ref.numero);
}

export function parcelLabel(p: Pick<Parcel, 'section' | 'numero'>): string {
  return `${p.section} ${p.numero}`;
}
