import type { LngLat } from './geometry';

type Troncon={id?:string;geometry?:GeoJSON.Geometry|null;properties?:Record<string,unknown>};
export type Voirie={distance:number;largeur:number|null;voies:number|null;carrefour:number|null};
type Ligne={points:LngLat[];distance:number;largeur:number|null;voies:number|null};

function distanceSegment([x,y]:LngLat,[u,v]:LngLat) {
  const dx=u-x, dy=v-y;
  const t=Math.max(0,Math.min(1,-(dx*x+dy*y)/(dx*dx+dy*dy || 1)));
  return Math.hypot(x+t*dx,y+t*dy);
}

export function lireVoirie([lon,lat]:LngLat,features:Troncon[]):Voirie|null {
  const k=111320*Math.cos(lat*Math.PI/180);
  const routes:Ligne[]=[];
  const ids=new Set<string>();
  for (const f of features) {
    const p=f?.properties;
    if (!p || p.etat_de_l_objet!=='En service' || p.fictif!==false ||
      (p.position_par_rapport_au_sol!=='0' && p.position_par_rapport_au_sol!==0) ||
      !/^Route à [12] chaussées?$|^Route empierrée$|^Bretelle$/.test(String(p.nature))) continue;
    if (f.geometry?.type!=='LineString' || f.geometry.coordinates.length<2) continue;
    const points=f.geometry.coordinates;
    if (points.some(v=>!Array.isArray(v)||!Number.isFinite(v[0])||!Number.isFinite(v[1])||
      Math.abs(v[0])>180||Math.abs(v[1])>90)) continue;
    const id=String(p.cleabs||f.id||JSON.stringify(points));
    if (ids.has(id)) continue;
    ids.add(id);
    const xy:LngLat[]=points.map(([x,y])=>[(x-lon)*k,(y-lat)*110540]);
    let distance=Infinity;
    for (let i=1;i<xy.length;i++) distance=Math.min(distance,distanceSegment(xy[i-1],xy[i]));
    if (distance>40) continue;
    const w=p.largeur_de_chaussee,n=p.nombre_de_voies;
    routes.push({points:xy,distance,largeur:typeof w==='number' && w>0 && w<100?w:null,
      voies:typeof n==='number' && Number.isInteger(n) && n>0 && n<=12?n:null});
  }
  if (!routes.length) return null;
  // Deux routes qui se croisent sur la carte ne forment pas nécessairement un carrefour.
  // Exiger trois branches distinctes partageant une extrémité au niveau du sol.
  const noeuds=new Map<string,{distance:number;caps:number[]}>();
  for (const {points} of routes) {
    for (const sens of [points,[...points].reverse()]) {
      const [x,y]=sens[0],distance=Math.hypot(x,y);
      if (distance>40) continue;
      const suite=sens.find(([a,b])=>Math.hypot(a-x,b-y)>=1);
      if (!suite) continue;
      const cle=x.toFixed(2)+','+y.toFixed(2);
      const noeud=noeuds.get(cle)??{distance,caps:[]};
      const cap=Math.atan2(suite[1]-y,suite[0]-x)*180/Math.PI;
      if (noeud.caps.every(a=>Math.abs((a-cap+540)%360-180)>15)) noeud.caps.push(cap);
      noeuds.set(cle,noeud);
    }
  }
  const jonction=[...noeuds.values()].filter(n=>n.caps.length>=3).sort((a,b)=>a.distance-b.distance)[0];
  const {distance,largeur,voies}=routes.sort((a,b)=>a.distance-b.distance)[0];
  return {distance:Math.round(distance),largeur,voies,carrefour:jonction?Math.round(jonction.distance):null};
}

export function decrireVoirie(v:Voirie) {
  const infos=['Axe routier à environ '+v.distance+' m'];
  if (v.largeur!==null) infos.push('chaussée de '+String(v.largeur).replace('.',',')+' m');
  if (v.voies!==null) infos.push(v.voies+' voie'+(v.voies>1?'s':''));
  if (v.carrefour!==null) infos.push('carrefour possible à '+v.carrefour+' m');
  return infos.join(' · ');
}
