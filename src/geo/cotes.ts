import { largestOuterRing, makeFrame, polygonsOf, signedArea, toLngLat, toLocal, type LngLat, type XY } from './geometry';

export type Cote = { a: LngLat; b: LngLat; longueurM: number };

const distance = (a: XY, b: XY) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const ecart = (p: XY, a: XY, b: XY) => {
  const l = distance(a, b);
  return l < 1e-6 ? distance(p, a) : Math.abs((b[0] - a[0]) * (a[1] - p[1]) - (a[0] - p[0]) * (b[1] - a[1])) / l;
};

/**
 * Côtés lisibles d'une parcelle. Le cadastre découpe souvent une limite droite en plusieurs segments :
 * les points qui s'écartent de moins de `toleranceM` de la ligne sont ignorés.
 * Sens antihoraire garanti : l'extérieur est toujours à droite de a → b.
 */
export function cotesParcelle(geometry: GeoJSON.Geometry, toleranceM = 0.5): Cote[] {
  if (!polygonsOf(geometry).every((p) => p[0]?.length)) return [];
  const ring = largestOuterRing(geometry);
  if (!ring || ring.length < 4) return [];
  const f = makeFrame(ring[0]);
  let pts: XY[] = ring.slice(0, -1).map((p) => toLocal(f, p));
  if (signedArea(pts) < 0) pts = pts.reverse();
  while (pts.length > 3) {
    let index = -1;
    let min = toleranceM;
    for (let i = 0; i < pts.length; i++) {
      const e = ecart(pts[i], pts[(i + pts.length - 1) % pts.length], pts[(i + 1) % pts.length]);
      if (e < min) { min = e; index = i; }
    }
    if (index < 0) break;
    pts.splice(index, 1);
  }
  return pts.map((p, i) => {
    const q = pts[(i + 1) % pts.length];
    return { a: toLngLat(f, p), b: toLngLat(f, q), longueurM: distance(p, q) };
  });
}
