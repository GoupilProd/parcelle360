// Poids appris hors ligne sur des ventes de maisons. Voir benchmarks/FORMES.md.
const poids = [-1.1393, -1.7283, -1.0967, -0.5894, -0.0682, 0.0587, 0.1032, 0.1062, 0.0845, -0.0324];

type Geometrie = GeoJSON.Polygon | GeoJSON.MultiPolygon;

// Quotient isopérimétrique 4πA/P² dans un plan tangent local.
// On ignore les trous et les géométries multiples en leur donnant un poids neutre.
export function compacite(g: Geometrie): number | null {
  const polygon = g.type === 'Polygon' ? g.coordinates :
    g.type === 'MultiPolygon' && g.coordinates.length === 1 ? g.coordinates[0] : null;
  if (polygon?.length !== 1) return null;
  const ring = polygon[0];
  if (!ring || ring.length < 4) return null;
  const first = ring[0], last = ring[ring.length - 1];
  if (!first || !last || first[0] !== last[0] || first[1] !== last[1]) return null;
  const k = Math.cos(first[1] * Math.PI / 180);
  let x = 0, y = 0, doubleArea = 0, perimeter = 0;
  for (const point of ring) {
    if (!point || !Number.isFinite(point[0]) || !Number.isFinite(point[1]) ||
        Math.abs(point[0]) > 180 || Math.abs(point[1]) >= 90) return null;
    const u = (point[0] - first[0]) * k, v = point[1] - first[1];
    doubleArea += x * v - y * u;
    perimeter += Math.hypot(u - x, v - y);
    x = u;
    y = v;
  }
  const value = 2 * Math.PI * Math.abs(doubleArea) / (perimeter * perimeter);
  return value > 0 && value <= 1 ? value : null;
}

type Parcelle = { idu: string; geometry: Geometrie };
type Candidat = { parcel: Parcelle; score: number };
// Les candidats arrivent déjà classés par score puis ID, avec les effectifs
// d’ex æquo calculés sur la liste entière. Figer les 20 avant le départage.
export function ordonnerVingt<T extends Candidat>(
  classes: readonly T[], type: string | null, terrain: number | null,
): T[] {
  const visibles = classes.slice(0, 20);
  if (type !== 'maison' || terrain === null || !Number.isFinite(terrain) || terrain <= 0 || terrain % 10 === 0) {
    return visibles;
  }
  const cache = new Map<Parcelle, number>();
  function indice(p: Parcelle) {
    const saved = cache.get(p);
    if (saved !== undefined) return saved;
    const c = compacite(p.geometry);
    const value = c === null ? 0 : poids[Math.min(9, Math.floor(10 * c))];
    cache.set(p, value);
    return value;
  }
  return visibles.sort((a, b) => b.score - a.score
    || indice(b.parcel) - indice(a.parcel)
    || a.parcel.idu.localeCompare(b.parcel.idu));
}
