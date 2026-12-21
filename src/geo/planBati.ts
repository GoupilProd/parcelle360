type Geometry = GeoJSON.Polygon | GeoJSON.MultiPolygon;
type Point = [number, number];
type Forme = 'rectangle' | 'L' | 'U';
export type PlanBati = {
  cible?: [number,number];
  vue: ReturnType<typeof vuePlan>;
  forme: Forme | null;
  couverture: string[];
  annexeProche: boolean;
  annexes?: string[];
};

export type Volume = { geometry:Geometry; surface:number; usage:string; toit?:unknown };

// Codification Dmatto des fichiers fonciers. Les deux positions peuvent différer.
export function couvertureIgn(code:unknown):string[] {
  if (typeof code !== 'string' || !/^[0-49]{2}$/.test(code)) return [];
  const labels = ['indéterminé','tuiles','ardoises','zinc ou aluminium','béton'];
  if (code==='00') return [];
  return [...new Set([...code].filter(x=>x!=='0').map(x=>labels[Number(x)] ?? 'autre matériau'))];
}

function ring(g:Geometry) {
  const polygon = g.type==='Polygon' ? g.coordinates :
    g.coordinates.length===1 ? g.coordinates[0] : null;
  if (polygon?.length!==1) return null;
  const r=polygon[0];
  if (!r || r.length<4 || r.length>200 || r.some(p=>!Number.isFinite(p?.[0]) ||
    !Number.isFinite(p?.[1]) || Math.abs(p[0])>180 || Math.abs(p[1])>=90)) return null;
  const last=r[r.length-1];
  if (last[0]!==r[0][0] || last[1]!==r[0][1]) return null;
  return r.slice(0,-1);
}

const dist = (a:Point,b:Point) => Math.hypot(b[0]-a[0],b[1]-a[1]);
const cross = (a:Point,b:Point,c:Point) =>
  (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);

// Éliminer les sommets quasi alignés sans lisser un retour de mur important.
function simplifier(contour:Point[]) {
  const p=contour.slice();
  while (p.length>3) {
    const i=p.findIndex((v,j)=>{
      const a=p[(j+p.length-1)%p.length], b=p[(j+1)%p.length];
      const d=dist(a,b);
      return d>0 && Math.abs(cross(a,b,v))/d<=.25 && dist(a,v)+dist(v,b)<=d+.25;
    });
    if (i<0) break;
    p.splice(i,1);
  }
  return p;
}

export function reconnaitrePlan(contour:Point[]):Forme|null {
  const p=simplifier(contour);
  const n=p.length;
  if (![4,6,8].includes(n)) return null;
  const turns:number[]=[];
  for (let i=0;i<n;i++) {
    const a=p[i], b=p[(i+1)%n], c=p[(i+2)%n];
    const signed=cross(a,b,c)/(dist(a,b)*dist(b,c));
    // Murs de 1,5 m au moins et angles droits à 12° près.
    if (!Number.isFinite(signed) || dist(a,b)<1.5 || Math.abs(signed)<Math.cos(Math.PI/15)) return null;
    turns.push(Math.sign(signed));
    for (let j=i+2;j<n;j++) {
      if (i===0 && j===n-1) continue;
      const u=p[j],v=p[(j+1)%n];
      if (cross(a,b,u)*cross(a,b,v)<=0 && cross(u,v,a)*cross(u,v,b)<=0 &&
          Math.max(Math.min(a[0],b[0]),Math.min(u[0],v[0]))<=Math.min(Math.max(a[0],b[0]),Math.max(u[0],v[0])) &&
          Math.max(Math.min(a[1],b[1]),Math.min(u[1],v[1]))<=Math.min(Math.max(a[1],b[1]),Math.max(u[1],v[1]))) return null;
    }
  }
  const total=turns.reduce((sum,t)=>sum+t,0);
  if (Math.abs(total)!==4) return null;
  if (n===4) return 'rectangle';
  // Un léger renfoncement de façade n'est pas une aile. Mesurer les deux
  // côtés de chaque angle rentrant relativement à l'étendue sur le même axe.
  for (let i=0;i<n;i++) {
    if (turns[i]*total>=0) continue;
    const b=p[(i+1)%n];
    for (const a of [p[i],p[(i+2)%n]]) {
      const longueur=dist(a,b);
      const positions=p.map(q=>((q[0]-b[0])*(a[0]-b[0])+(q[1]-b[1])*(a[1]-b[1]))/longueur);
      if (longueur<.18*(Math.max(...positions)-Math.min(...positions))) return null;
    }
  }
  if (n===6) return 'L';
  // Les deux angles rentrants doivent être consécutifs, ce qui exclut T et Z.
  return turns.some((t,i)=>t*total<0 && t===turns[(i+1)%n]) ? 'U' : null;
}

// Deux segments quasi parallèles proches sur au moins deux mètres.
// Ne conclut ni à un mur commun ni à l'usage de garage.
function voisine(p:Point[],q:Point[]) {
  return p.some((a,i)=>{
    const b=p[(i+1)%p.length], len=dist(a,b);
    if (len<2) return false;
    const proj=(v:Point)=>((v[0]-a[0])*(b[0]-a[0])+(v[1]-a[1])*(b[1]-a[1]))/len;
    return q.some((c,j)=>{
      const d=q[(j+1)%q.length];
      if (Math.max(Math.abs(cross(a,b,c)),Math.abs(cross(a,b,d)))>.3*len) return false;
      const u=proj(c),v=proj(d);
      return Math.min(len,Math.max(u,v))-Math.max(0,Math.min(u,v))>=2;
    });
  });
}

export function planBati(volumes:Volume[]):PlanBati|null {
  const res=volumes.filter(v=>/^résidentiel$/i.test(v.usage) && v.surface>=15);
  if (res.length!==1) return null;
  const main=res[0], r=ring(main.geometry);
  if (!r) return null;
  const [lon,lat]=r[0], k=Math.cos(lat*Math.PI/180);
  const proj=(p:number[]):Point=>[(p[0]-lon)*111320*k,(lat-p[1])*111320];
  const contour=r.map(proj);
  if (Math.abs(contour.reduce((sum,v,i)=>sum+cross([0,0],v,contour[(i+1)%contour.length]),0))<1) return null;
  const annexes=new Set<string>();
  let annexeProche=false;
  const centre=(points:Point[],i:number)=>{
    const values=points.map(p=>p[i]);
    return (Math.min(...values)+Math.max(...values))/2;
  };
  for (const v of volumes) {
    if (!/^annexe$/i.test(v.usage) || !Number.isFinite(v.surface) || v.surface<6 || v.surface>=main.surface) continue;
    const q=ring(v.geometry);
    if (!q) continue;
    const polygone=q.map(proj);
    if (voisine(contour,polygone)) annexeProche=true;
    const dx=centre(polygone,0)-centre(contour,0),dy=centre(polygone,1)-centre(contour,1);
    if (Math.hypot(dx,dy)<2) continue;
    const n=Math.round(Math.atan2(dy,dx)*4/Math.PI);
    annexes.add(['à l’est','au sud-est','au sud','au sud-ouest','à l’ouest','au nord-ouest','au nord','au nord-est'][(n+8)%8]);
  }
  return {vue:vuePlan(r),forme:reconnaitrePlan(contour),couverture:couvertureIgn(main.toit),annexeProche,annexes:[...annexes]};
}

// Projection Web Mercator de la même fenêtre pour le tracé et le fond IGN.
export function vuePlan(r:number[][]) {
  const rad=Math.PI/180, rayon=6378137;
  const xy=r.map(([lon,lat])=>[rayon*lon*rad,rayon*Math.log(Math.tan(Math.PI/4+lat*rad/2))]);
  if (xy.length<3 || xy.some(p=>!p.every(Number.isFinite))) return null;
  const x=xy.map(p=>p[0]), y=xy.map(p=>p[1]);
  const w=Math.min(...x), e=Math.max(...x), s=Math.min(...y), n=Math.max(...y);
  const cote=Math.max(e-w,n-s)*1.65;
  if (cote<1 || cote>2000) return null;
  const left=(w+e-cote)/2, bottom=(s+n-cote)/2;
  const bbox=[left,bottom,left+cote,bottom+cote].map(v=>v.toFixed(3)).join(',');
  const points=xy.map(([a,b])=>[(a-left)*512/cote,512-(b-bottom)*512/cote].map(v=>v.toFixed(2)).join(',')).join(' ');
  const uri='https://data.geopf.fr/wms-r/wms?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=ORTHOIMAGERY.ORTHOPHOTOS&STYLES=&CRS=EPSG:3857&BBOX='+bbox+'&WIDTH=512&HEIGHT=512&FORMAT=image/jpeg';
  return {points,uri};
}
