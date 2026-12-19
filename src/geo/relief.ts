// Géométrie et calculs de relief, indépendants du réseau et de l'interface.
// Projection locale métrique, adaptée à l'échelle d'un terrain.
import type { LngLat } from './geometry';

type XY = [number, number];
type Polygon = XY[][];
type Cut = { a: XY; b: XY; length: number };
const METRES_PER_DEGREE = 6378137 * Math.PI / 180;
const MAX_COMPONENTS = 8;

export type ReliefPlan = {
  points: LngLat[];
  profile: { indices: number[]; lengthM: number } | null;
  eastWestM: number;
  northSouthM: number;
  perimeterM: number;
  sampledComponents: number;
  totalComponents: number;
};

export type Relief = {
  plan: ReliefPlan;
  altitudeMin: number | null;
  altitudeMax: number | null;
  denivele: number | null;
  validPoints: number;
  partial: boolean;
  profile: { distanceM: number; altitude: number | null }[];
  penteMoyennePct: number | null;
};

function bounds(points: XY[]) {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const [x, y] of points) {
    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    minY = Math.min(minY, y); maxY = Math.max(maxY, y);
  }
  return { minX, maxX, minY, maxY };
}

function area(ring: XY[]) {
  let sum = 0;
  for (let i = 0; i < ring.length; i++) {
    const [x, y] = ring[i];
    const [nx, ny] = ring[(i + 1) % ring.length];
    sum += x * ny - nx * y;
  }
  return Math.abs(sum / 2);
}

function perimeter(ring: XY[]) {
  let sum = 0;
  for (let i = 0; i < ring.length; i++) {
    const [x, y] = ring[i];
    const [nx, ny] = ring[(i + 1) % ring.length];
    sum += Math.hypot(nx - x, ny - y);
  }
  return sum;
}

// Intersections d'une droite horizontale avec tous les anneaux. La règle
// paire/impaire exclut les trous et sépare les parties concaves.
function intervals(poly: Polygon, y: number): [number, number][] {
  const crosses: number[] = [];
  for (const ring of poly) {
    for (let i = 0; i < ring.length; i++) {
      const [x1, y1] = ring[i];
      const [x2, y2] = ring[(i + 1) % ring.length];
      if ((y1 > y) !== (y2 > y)) crosses.push(x1 + (y - y1) * (x2 - x1) / (y2 - y1));
    }
  }
  crosses.sort((a, b) => a - b);
  const out: [number, number][] = [];
  for (let i = 0; i + 1 < crosses.length; i += 2) {
    if (crosses[i + 1] - crosses[i] > 0.02) out.push([crosses[i], crosses[i + 1]]);
  }
  return out;
}

function rotate(p: XY, cos: number, sin: number): XY {
  return [p[0] * cos + p[1] * sin, -p[0] * sin + p[1] * cos];
}
function unrotate(p: XY, cos: number, sin: number): XY {
  return [p[0] * cos - p[1] * sin, p[0] * sin + p[1] * cos];
}

export function planRelief(geometry: GeoJSON.Polygon | GeoJSON.MultiPolygon): ReliefPlan | null {
  const source = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  const first = source[0]?.[0]?.[0];
  if (!first || !Number.isFinite(first[0]) || !Number.isFinite(first[1])) return null;
  const origin: LngLat = [first[0], first[1]];
  const kx = METRES_PER_DEGREE * Math.cos(origin[1] * Math.PI / 180);
  if (!(kx > 0) || Math.abs(origin[1]) > 85) return null;
  const polygons: Polygon[] = [];
  for (const poly of source) {
    if (!poly.length || poly.some(r => r.length < 4 || r.some(p => !Number.isFinite(p[0]) ||
      !Number.isFinite(p[1]) || Math.abs(p[0]) > 180 || Math.abs(p[1]) > 85 || Math.abs(p[0] - origin[0]) > 180))) return null;
    const projected: Polygon = poly.map(r => r.map(p => [(p[0] - origin[0]) * kx, (p[1] - origin[1]) * METRES_PER_DEGREE]));
    if (area(projected[0]) <= 0.01) return null;
    polygons.push(projected);
  }
  if (!polygons.length) return null;
  const all = bounds(polygons.flatMap(p => p[0]));
  const eastWestM = all.maxX - all.minX;
  const northSouthM = all.maxY - all.minY;
  // La projection locale n'est pas adaptée aux géométries très étendues.
  if (!Number.isFinite(eastWestM) || !Number.isFinite(northSouthM) || Math.max(eastWestM, northSouthM) > 20000) return null;

  const points: LngLat[] = [];
  const memo = new Map<string, number>();
  const add = (p: XY) => {
    const lngLat: LngLat = [origin[0] + p[0] / kx, origin[1] + p[1] / METRES_PER_DEGREE];
    const key = lngLat.map(v => v.toFixed(8)).join(',');
    const known = memo.get(key);
    if (known != null) return known;
    const index = points.length;
    points.push(lngLat);
    memo.set(key, index);
    return index;
  };

  let best: Cut | null = null;
  let sampledComponents = 0;
  // Un budget fixe évite de multiplier les points sur les multipolygones complexes.
  const selected = [...polygons].sort((a, b) => area(b[0]) - area(a[0])).slice(0, MAX_COMPONENTS);
  for (const poly of selected) {
    let sampled = false;
    for (const degrees of [0, 45, 90, 135]) {
      const angle = degrees * Math.PI / 180;
      const cos = Math.cos(angle), sin = Math.sin(angle);
      const rotated = poly.map(r => r.map(p => rotate(p, cos, sin)));
      const b = bounds(rotated[0]);
      const height = b.maxY - b.minY;
      if (!(height > 0.02)) continue;
      for (let row = 0; row < 7; row++) {
        const y = b.minY + (row + 0.5) * height / 7;
        const cuts = intervals(rotated, y).sort((a, b2) => (b2[1] - b2[0]) - (a[1] - a[0]));
        if (!cuts.length) continue;
        const [left, right] = cuts[0];
        // Petit retrait de la limite pour rester dans la parcelle.
        const margin = Math.min(0.25, (right - left) * 0.025);
        const a = unrotate([left + margin, y], cos, sin);
        const end = unrotate([right - margin, y], cos, sin);
        const length = Math.hypot(end[0] - a[0], end[1] - a[1]);
        if (!best || length > best.length) best = { a, b: end, length };
        // Grille intérieure sur deux axes ; plusieurs intervalles si la forme est concave.
        if (degrees === 0 || degrees === 90) {
          for (const [l, r] of cuts.slice(0, 2)) {
            for (const fraction of [0.08, 0.5, 0.92]) {
              add(unrotate([l + fraction * (r - l), y], cos, sin));
              sampled = true;
            }
          }
        }
      }
    }
    if (sampled) sampledComponents++;
  }

  let profile: ReliefPlan['profile'] = null;
  if (best && best.length >= 1) {
    const count = Math.min(25, Math.max(3, Math.floor(best.length / 5) + 1));
    const indices = Array.from({ length: count }, (_, i) => {
      const t = i / (count - 1);
      return add([best!.a[0] + t * (best!.b[0] - best!.a[0]), best!.a[1] + t * (best!.b[1] - best!.a[1])]);
    });
    profile = { indices, lengthM: best.length };
  }
  if (!points.length) return null;
  return { points, profile, eastWestM, northSouthM, perimeterM: polygons.reduce((sum, p) => sum + p.reduce((n, r) => n + perimeter(r), 0), 0),
    sampledComponents, totalComponents: polygons.length };
}

// IGN : -99999 hors couverture. Le zéro et les altitudes négatives réalistes
// restent des valeurs valides. Une réponse de longueur différente n'est jamais
// associée aux points, car l'alignement ne pourrait pas être garanti.
export function parseElevations(data: unknown, length: number): (number | null)[] {
  const values = (data as { elevations?: unknown } | null)?.elevations;
  if (!Array.isArray(values) || values.length !== length) throw new Error('Réponse altimétrique invalide');
  return values.map(v => typeof v === 'number' && Number.isFinite(v) && v >= -500 && v <= 9000 ? v : null);
}

export function analyseRelief(plan: ReliefPlan, altitudes: (number | null)[]): Relief {
  if (altitudes.length !== plan.points.length) throw new Error('Nombre d’altitudes incohérent');
  const valid = altitudes.filter((v): v is number => v != null && Number.isFinite(v));
  const min = valid.length >= 3 ? Math.min(...valid) : null;
  const max = valid.length >= 3 ? Math.max(...valid) : null;
  const line = plan.profile;
  const profile = line ? line.indices.map((index, i) => ({
    distanceM: i * line.lengthM / (line.indices.length - 1),
    altitude: altitudes[index] ?? null,
  })) : [];
  // Moyenne de la valeur absolue des pentes successives de la coupe,
  // uniquement lorsque tous ses échantillons sont valides et assez espacés.
  let penteMoyennePct: number | null = null;
  if (line && line.lengthM >= 10 && profile.length >= 3 && profile.every(p => p.altitude != null && Number.isFinite(p.altitude))) {
    let ascent = 0;
    for (let i = 1; i < profile.length; i++) ascent += Math.abs(profile[i].altitude! - profile[i - 1].altitude!);
    penteMoyennePct = ascent / line.lengthM * 100;
  }
  return { plan, altitudeMin: min, altitudeMax: max, denivele: min == null || max == null ? null : max - min,
    validPoints: valid.length, partial: valid.length !== plan.points.length || plan.sampledComponents !== plan.totalComponents, profile, penteMoyennePct };
}
