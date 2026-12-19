// Géométrie locale et simulations de projet. Aucun verdict réglementaire.
import type { LngLat } from './geometry';
type XY = [number, number];
type Polygon = XY[][];
type Area = GeoJSON.Polygon | GeoJSON.MultiPolygon;
const DEG = 6378137 * Math.PI / 180;
const EPS = 1e-7;

function localFrame(g: Area) {
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  const first = polys[0]?.[0]?.[0];
  if (!first || !Number.isFinite(first[0]) || !Number.isFinite(first[1]) || Math.abs(first[1]) > 85) return null;
  const kx = DEG * Math.cos(first[1] * Math.PI / 180);
  const local = (p: GeoJSON.Position): XY => [(p[0] - first[0]) * kx, (p[1] - first[1]) * DEG];
  const global = (p: XY): LngLat => [first[0] + p[0] / kx, first[1] + p[1] / DEG];
  const project = (shape: Area): Polygon[] => (shape.type === 'Polygon' ? [shape.coordinates] : shape.coordinates)
    .map(p => p.map(r => r.map(local)));
  const rings = project(g);
  if (!rings.length || rings.some(p => !p.length || p.some(r => r.length < 4 || r.some(([x,y]) => !Number.isFinite(x) || !Number.isFinite(y) || Math.abs(x) > 40000 || Math.abs(y) > 40000)))) return null;
  return { rings, local, global, project };
}

function edges(r: XY[]): [XY, XY][] {
  return r.map((p, i) => [p, r[(i + 1) % r.length]] as [XY, XY]).filter(([a,b]) => a[0] !== b[0] || a[1] !== b[1]);
}
const cross = (a: XY, b: XY, c: XY) => (b[0]-a[0])*(c[1]-a[1]) - (b[1]-a[1])*(c[0]-a[0]);
function onSegment(p: XY, a: XY, b: XY) {
  return Math.abs(cross(a,b,p)) < EPS && p[0] >= Math.min(a[0],b[0])-EPS && p[0] <= Math.max(a[0],b[0])+EPS &&
    p[1] >= Math.min(a[1],b[1])-EPS && p[1] <= Math.max(a[1],b[1])+EPS;
}
function intersects(a: XY, b: XY, c: XY, d: XY) {
  const ca=cross(a,b,c), da=cross(a,b,d), ac=cross(c,d,a), bc=cross(c,d,b);
  if (((ca>EPS && da< -EPS)||(ca< -EPS&&da>EPS)) && ((ac>EPS&&bc< -EPS)||(ac< -EPS&&bc>EPS))) return true;
  return onSegment(c,a,b)||onSegment(d,a,b)||onSegment(a,c,d)||onSegment(b,c,d);
}
function inRing(p: XY, ring: XY[], inclusive = true): boolean {
  let inside = false;
  for (const [a,b] of edges(ring)) {
    if (onSegment(p,a,b)) return inclusive;
    if ((a[1]>p[1]) !== (b[1]>p[1]) && p[0] < a[0]+(p[1]-a[1])*(b[0]-a[0])/(b[1]-a[1])) inside=!inside;
  }
  return inside;
}
function inPolygon(p: XY, poly: Polygon) {
  return inRing(p,poly[0],false) && !poly.slice(1).some(r => inRing(p,r,true));
}
const ringEdges = (p: Polygon) => p.flatMap(edges);
const ringCrosses = (a: XY[], b: Polygon) => edges(a).some(([p,q]) => ringEdges(b).some(([r,s]) => intersects(p,q,r,s)));

export type Placement = { geometry: GeoJSON.Polygon; inside: boolean; buildingConflict: boolean | null; areaM2: number };
export function simulatePlacement(parcel: Area, center: LngLat, offsetEastM: number, offsetNorthM: number, widthM: number, depthM: number, angle: number, buildings: Area[] | null): Placement | null {
  const f = localFrame(parcel);
  if (!f || ![...center,offsetEastM,offsetNorthM,widthM,depthM,angle].every(Number.isFinite) || widthM < 1 || depthM < 1 || widthM > 200 || depthM > 200) return null;
  const [x,y] = f.local(center);
  const c=Math.cos(angle*Math.PI/180),s=Math.sin(angle*Math.PI/180);
  const corners: XY[] = ([[-widthM/2,-depthM/2],[widthM/2,-depthM/2],[widthM/2,depthM/2],[-widthM/2,depthM/2]] as XY[])
    .map(([u,v]) => [x+offsetEastM+u*c-v*s,y+offsetNorthM+u*s+v*c]);
  const rect = [...corners,corners[0]];
  const inside = f.rings.some(poly => corners.every(p => inPolygon(p,poly)) && !ringCrosses(rect,poly)
    && !poly.slice(1).some(hole => hole.some(p => inRing(p,rect))));
  let buildingConflict: boolean | null = buildings == null ? null : false;
  if (buildings) {
    for (const building of buildings) {
      for (const poly of f.project(building)) {
        if (!poly[0]?.length || poly.some(r=>r.some(([a,b])=>!Number.isFinite(a)||!Number.isFinite(b)))) { buildingConflict = buildingConflict === true ? true : null; continue; }
        if (ringCrosses(rect,poly) || corners.some(p=>inPolygon(p,poly)) || poly[0].some(p=>inRing(p,rect))) buildingConflict=true;
      }
    }
  }
  return { geometry:{type:'Polygon',coordinates:[rect.map(f.global)]}, inside, buildingConflict, areaM2:widthM*depthM };
}

function distancePointSegment(p: XY,a: XY,b: XY) {
  const dx=b[0]-a[0],dy=b[1]-a[1],len=dx*dx+dy*dy;
  const t=len ? Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/len)) : 0;
  return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy);
}
function distanceSegments(a: XY,b: XY,c: XY,d: XY) {
  if (intersects(a,b,c,d)) return 0;
  return Math.min(distancePointSegment(a,c,d),distancePointSegment(b,c,d),distancePointSegment(c,a,b),distancePointSegment(d,a,b));
}

// Distance à l'axe dessiné, pas à l'entrée de la propriété.
export function distanceToRoad(parcel: Area, road: GeoJSON.LineString | GeoJSON.MultiLineString): number | null {
  const f=localFrame(parcel);
  if (!f) return null;
  const lines=road.type==='LineString'?[road.coordinates]:road.coordinates;
  let min=Infinity;
  for (const line of lines) {
    const pts=line.map(f.local);
    for(let i=1;i<pts.length;i++) {
      const a=pts[i-1],b=pts[i];
      if(![...a,...b].every(Number.isFinite)) continue;
      for(const poly of f.rings){
        if(inPolygon(a,poly)||inPolygon(b,poly)) return 0;
        for(const [c,d] of ringEdges(poly)){
          min=Math.min(min,distanceSegments(a,b,c,d));
          if(min===0)return 0;
        }
      }
    }
  }
  return Number.isFinite(min)?min:null;
}

// Durée astronomique du jour, horizon dégagé. Déclinaison approximative du soleil
// aux deux solstices : pas une mesure de rayonnement ni une simulation d'ombre.
export function daylightAtSolstices(latitude: number) {
  if (!Number.isFinite(latitude) || Math.abs(latitude)>85) return null;
  const lat=latitude*Math.PI/180;
  const calc=(declinationDeg:number)=>{
    const decl=declinationDeg*Math.PI/180;
    const c=(Math.cos(90.833*Math.PI/180)-Math.sin(lat)*Math.sin(decl))/(Math.cos(lat)*Math.cos(decl));
    return Math.acos(Math.max(-1,Math.min(1,c)))*24/Math.PI;
  };
  return { juneHours: calc(23.44), decemberHours: calc(-23.44) };
}

export type BudgetInput = { purchase: number; fees: number; works: number; rent: number; expenses: number; vacant: number };
export function rentalScenario(v: BudgetInput) {
  if(!Object.values(v).every(n=>Number.isFinite(n)&&n>=0)||v.purchase<=0||v.vacant>12) return null;
  const total=v.purchase+v.fees+v.works;
  const collected=v.rent*(12-v.vacant);
  const annualExpenses=v.expenses*12;
  if(![total,collected,annualExpenses].every(Number.isFinite)) return null;
  const remaining=collected-annualExpenses,grossPct=collected/total*100;
  if(![remaining,grossPct].every(Number.isFinite))return null;
  return { total, collected, annualExpenses, remaining, grossPct };
}
