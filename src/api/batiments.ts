// Bâtiments de la BD TOPO (IGN) via le service WFS de la Géoplateforme,
// puis calcul de la surface bâtie à l'intérieur de la parcelle.
import { intersect } from '@turf/intersect';
import { featureCollection, feature } from '@turf/helpers';
import { getJson, qs } from './http';
import { bbox, geometryAreaM2, polygonsOf } from '../geo/geometry';

const WFS = 'https://data.geopf.fr/wfs/ows';

export type Building = {
  id: string;
  geometry: GeoJSON.Polygon | GeoJSON.MultiPolygon; // partie située dans la parcelle
  areaInParcelM2: number;
  heightM: number | null;
  floors: number | null;
  usage: string | null;
};

// Le service renvoie parfois les coordonnées dans l'ordre latitude, longitude :
// en France métropolitaine et outre-mer, une longitude > latitude est impossible
// hors cas très particuliers, ce qui permet de détecter l'inversion.
function fixAxisOrder(g: GeoJSON.Geometry): GeoJSON.Geometry {
  const polys = polygonsOf(g);
  const first = polys[0]?.[0]?.[0];
  if (!first) return g;
  const [a, b] = first;
  const looksSwapped = a > 40 && a < 52 && (b < 10 && b > -6);
  if (!looksSwapped) return g;
  const swap = (rings: GeoJSON.Position[][]) => rings.map((r) => r.map(([x, y]) => [y, x]));
  return g.type === 'Polygon'
    ? { type: 'Polygon', coordinates: swap(g.coordinates as GeoJSON.Position[][]) }
    : { type: 'MultiPolygon', coordinates: polys.map(swap) };
}

export async function buildingsInParcel(parcel: GeoJSON.Polygon | GeoJSON.MultiPolygon): Promise<Building[]> {
  const [w, s, e, n] = bbox(parcel);
  const url = `${WFS}?${qs({
    SERVICE: 'WFS',
    VERSION: '2.0.0',
    REQUEST: 'GetFeature',
    TYPENAMES: 'BDTOPO_V3:batiment',
    OUTPUTFORMAT: 'application/json',
    SRSNAME: 'CRS:84',
    BBOX: `${w},${s},${e},${n},CRS:84`,
    COUNT: 200,
  })}`;
  const data = await getJson<{ features: { id?: string; geometry: GeoJSON.Geometry; properties: Record<string, any> }[] }>(url);
  const parcelF = feature(parcel);
  const out: Building[] = [];
  for (const f of data.features ?? []) {
    if (!f.geometry) continue;
    const geom = fixAxisOrder(f.geometry);
    if (geom.type !== 'Polygon' && geom.type !== 'MultiPolygon') continue;
    let inter: GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon> | null = null;
    try {
      inter = intersect(featureCollection([parcelF, feature(geom)]));
    } catch {
      inter = null;
    }
    if (!inter) continue;
    const area = geometryAreaM2(inter.geometry);
    if (area < 1) continue; // ignore les simples contacts en limite
    const p = f.properties ?? {};
    out.push({
      id: String(f.id ?? p.cleabs ?? out.length),
      geometry: inter.geometry,
      areaInParcelM2: area,
      heightM: typeof p.hauteur === 'number' ? p.hauteur : null,
      floors: typeof p.nombre_d_etages === 'number' ? p.nombre_d_etages : null,
      usage: p.usage_1 ?? null,
    });
  }
  return out;
}
