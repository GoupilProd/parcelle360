// Outils géométriques simples, en mètres, dans une projection locale
// (équirectangulaire centrée sur la parcelle). Suffisant à l'échelle d'un terrain.

export type LngLat = [number, number];
export type Ring = LngLat[];
export type XY = [number, number];

const R = 6378137;
const RAD = Math.PI / 180;

export type LocalFrame = { lon0: number; lat0: number; kx: number; ky: number };

export function makeFrame(origin: LngLat): LocalFrame {
  const [lon0, lat0] = origin;
  return { lon0, lat0, kx: R * RAD * Math.cos(lat0 * RAD), ky: R * RAD };
}

export function toLocal(f: LocalFrame, p: LngLat): XY {
  return [(p[0] - f.lon0) * f.kx, (p[1] - f.lat0) * f.ky];
}

export function toLngLat(f: LocalFrame, p: XY): LngLat {
  return [p[0] / f.kx + f.lon0, p[1] / f.ky + f.lat0];
}

/** Aire signée (formule du lacet), en unités du repère. */
export function signedArea(ring: XY[]): number {
  let a = 0;
  for (let i = 0, n = ring.length; i < n; i++) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[(i + 1) % n];
    a += x1 * y2 - x2 * y1;
  }
  return a / 2;
}

export function ringAreaM2(ring: Ring, f?: LocalFrame): number {
  const frame = f ?? makeFrame(ring[0]);
  return Math.abs(signedArea(ring.map((p) => toLocal(frame, p))));
}

/** Aire d'un Polygon / MultiPolygon GeoJSON, trous déduits, en m². */
export function geometryAreaM2(g: GeoJSON.Geometry): number {
  const polys = polygonsOf(g);
  if (!polys.length) return 0;
  const f = makeFrame(polys[0][0][0] as LngLat);
  let total = 0;
  for (const poly of polys) {
    poly.forEach((ring, i) => {
      const a = ringAreaM2(ring as Ring, f);
      total += i === 0 ? a : -a;
    });
  }
  return total;
}

export function polygonsOf(g: GeoJSON.Geometry | null | undefined): GeoJSON.Position[][][] {
  if (!g) return [];
  if (g.type === 'Polygon') return [g.coordinates];
  if (g.type === 'MultiPolygon') return g.coordinates;
  return [];
}

export function pathLengthM(points: LngLat[]): number {
  if (points.length < 2) return 0;
  const f = makeFrame(points[0]);
  let d = 0;
  for (let i = 1; i < points.length; i++) {
    const a = toLocal(f, points[i - 1]);
    const b = toLocal(f, points[i]);
    d += Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  return d;
}

export function bbox(g: GeoJSON.Geometry): [number, number, number, number] {
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
  for (const poly of polygonsOf(g)) {
    for (const ring of poly) {
      for (const [x, y] of ring) {
        if (x < w) w = x;
        if (x > e) e = x;
        if (y < s) s = y;
        if (y > n) n = y;
      }
    }
  }
  return [w, s, e, n];
}

function pointInRing(p: XY, ring: XY[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

/** Plus grand polygone (anneau extérieur) d'une géométrie. */
export function largestOuterRing(g: GeoJSON.Geometry): Ring | null {
  let best: Ring | null = null;
  let bestA = -1;
  for (const poly of polygonsOf(g)) {
    const ring = poly[0] as Ring;
    const a = ringAreaM2(ring);
    if (a > bestA) {
      bestA = a;
      best = ring;
    }
  }
  return best;
}

/** Un point garanti à l'intérieur de la parcelle (utile pour interroger le PLU). */
export function pointOnSurface(g: GeoJSON.Geometry): LngLat | null {
  const ring = largestOuterRing(g);
  if (!ring) return null;
  const f = makeFrame(ring[0]);
  const loc = ring.map((p) => toLocal(f, p));
  // Barycentre de surface
  let cx = 0, cy = 0, a = 0;
  for (let i = 0; i < loc.length; i++) {
    const [x1, y1] = loc[i];
    const [x2, y2] = loc[(i + 1) % loc.length];
    const c = x1 * y2 - x2 * y1;
    a += c;
    cx += (x1 + x2) * c;
    cy += (y1 + y2) * c;
  }
  if (a !== 0) {
    const centroid: XY = [cx / (3 * a), cy / (3 * a)];
    if (pointInRing(centroid, loc)) return toLngLat(f, centroid);
    // Sinon : milieu du premier segment intérieur sur l'horizontale du barycentre
    const y = centroid[1];
    const xs: number[] = [];
    for (let i = 0; i < loc.length; i++) {
      const [x1, y1] = loc[i];
      const [x2, y2] = loc[(i + 1) % loc.length];
      if ((y1 > y) !== (y2 > y)) xs.push(x1 + ((y - y1) * (x2 - x1)) / (y2 - y1));
    }
    xs.sort((m, n) => m - n);
    if (xs.length >= 2) return toLngLat(f, [(xs[0] + xs[1]) / 2, y]);
  }
  return ring[0];
}

// ---------- Division d'une parcelle ----------

/** Garde la partie du polygone où dot(p, dir) <= c (Sutherland–Hodgman, un demi-plan). */
function clipHalfPlane(poly: XY[], dir: XY, c: number, keepBelow: boolean): XY[] {
  const out: XY[] = [];
  const val = (p: XY) => (p[0] * dir[0] + p[1] * dir[1] - c) * (keepBelow ? 1 : -1);
  for (let i = 0; i < poly.length; i++) {
    const cur = poly[i];
    const prev = poly[(i + poly.length - 1) % poly.length];
    const vc = val(cur);
    const vp = val(prev);
    if (vc <= 0) {
      if (vp > 0) out.push(interp(prev, cur, vp, vc));
      out.push(cur);
    } else if (vp <= 0) {
      out.push(interp(prev, cur, vp, vc));
    }
  }
  return out;
}

function interp(a: XY, b: XY, va: number, vb: number): XY {
  const t = va / (va - vb);
  return [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
}

export type Lot = { ring: Ring; areaM2: number };
export type Division = { lots: Lot[]; cuts: LngLat[][] ; cutLengthM: number };

/**
 * Découpe la parcelle en lots par des limites droites parallèles.
 * @param angleDeg orientation des nouvelles limites (0 = nord-sud)
 * @param shares parts de surface de chaque lot, ex. [0.5, 0.5]
 */
export function divideParcel(geometry: GeoJSON.Geometry, angleDeg: number, shares: number[]): Division | null {
  const outer = largestOuterRing(geometry);
  if (!outer || shares.length < 2) return null;
  const f = makeFrame(outer[0]);
  const poly = outer.slice(0, outer.length - 1).map((p) => toLocal(f, p));
  const t = (angleDeg * Math.PI) / 180;
  const dir: XY = [Math.cos(t), Math.sin(t)]; // limites perpendiculaires à dir
  const proj = poly.map((p) => p[0] * dir[0] + p[1] * dir[1]);
  const lo = Math.min(...proj);
  const hi = Math.max(...proj);
  const total = Math.abs(signedArea(poly));
  if (total <= 0) return null;

  const areaBelow = (c: number) => {
    const clipped = clipHalfPlane(poly, dir, c, true);
    return clipped.length >= 3 ? Math.abs(signedArea(clipped)) : 0;
  };
  const solve = (target: number) => {
    let a = lo, b = hi;
    for (let i = 0; i < 50; i++) {
      const m = (a + b) / 2;
      if (areaBelow(m) < target) a = m;
      else b = m;
    }
    return (a + b) / 2;
  };

  const sum = shares.reduce((s, v) => s + v, 0);
  const cutsC: number[] = [];
  let acc = 0;
  for (let i = 0; i < shares.length - 1; i++) {
    acc += shares[i] / sum;
    cutsC.push(solve(acc * total));
  }

  const bounds = [lo - 1, ...cutsC, hi + 1];
  const lots: Lot[] = [];
  for (let i = 0; i < bounds.length - 1; i++) {
    let part = clipHalfPlane(poly, dir, bounds[i + 1], true);
    part = clipHalfPlane(part, dir, bounds[i], false);
    if (part.length < 3) continue;
    const ring = part.map((p) => toLngLat(f, p));
    ring.push(ring[0]);
    lots.push({ ring, areaM2: Math.abs(signedArea(part)) });
  }

  // Segments de coupe (intersection de la droite avec la parcelle, du min au max)
  const normal: XY = [-dir[1], dir[0]];
  let cutLengthM = 0;
  const cuts: LngLat[][] = cutsC.map((c) => {
    const pts: number[] = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      const va = a[0] * dir[0] + a[1] * dir[1] - c;
      const vb = b[0] * dir[0] + b[1] * dir[1] - c;
      if ((va > 0) !== (vb > 0)) {
        const p = interp(a, b, va, vb);
        pts.push(p[0] * normal[0] + p[1] * normal[1]);
      }
    }
    if (pts.length < 2) return [];
    const s0 = Math.min(...pts);
    const s1 = Math.max(...pts);
    cutLengthM += s1 - s0;
    const at = (s: number): XY => [dir[0] * c + normal[0] * s, dir[1] * c + normal[1] * s];
    return [toLngLat(f, at(s0)), toLngLat(f, at(s1))];
  });

  return { lots, cuts, cutLengthM };
}

export function formatM2(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return "Non déterminé";
  return `${Math.round(v).toLocaleString('fr-FR')}\u00a0m²`;
}

export function formatM(v: number): string {
  if (v >= 1000) return `${(v / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} km`;
  return `${v.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} m`;
}
