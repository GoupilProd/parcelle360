import type { LngLat } from './geometry';
import type { VueRue } from './streetView';
import type { Reference } from './scenePhoto';

export type Voisin={id:string;point:LngLat;usage:string;hauteur:number|null};
export type RepereVoisin=Voisin & {direction:string;distance:number};
const directions=['nord','nord-est','est','sud-est','sud','sud-ouest','ouest','nord-ouest'];

function ecart(a:LngLat,b:LngLat) {
  const x=(b[0]-a[0])*111320*Math.cos(a[1]*Math.PI/180),y=(b[1]-a[1])*110540;
  return {cap:Math.atan2(x,y)*180/Math.PI,distance:Math.hypot(x,y)};
}

export function voisinsProches(cible:LngLat,voisins:Voisin[]):RepereVoisin[] {
  const vus=new Set<string>();
  const retenus:RepereVoisin[]=[];
  for (const v of voisins) {
    const {cap,distance}=ecart(cible,v.point);
    if (!v.id || vus.has(v.id) || !Number.isFinite(distance) || distance<2 || distance>40) continue;
    vus.add(v.id);
    retenus.push({...v,direction:directions[(Math.round(cap/45)+8)%8],distance:Math.round(distance)});
  }
  return retenus.sort((a,b)=>a.distance-b.distance || a.id.localeCompare(b.id));
}

// Position théorique par rapport à la cible, pas une preuve de visibilité.
export function coteVoisin(vue:VueRue,voisin:Voisin) {
  if (vue.angle===null || vue.champ===null || vue.champ>180 || vue.angle>vue.champ/2) return '';
  const {cap,distance}=ecart(vue.position,voisin.point);
  const delta=(cap-vue.cap+540)%360-180;
  if (distance<3 || Math.abs(delta)+vue.angle>vue.champ/2) return '';
  if (Math.abs(delta)<6) return distance+4<vue.distance?'masque possible':'';
  return delta<0?'à gauche':'à droite';
}

export function contexte(vue:VueRue|undefined,voisins:RepereVoisin[]) {
  return voisins.slice(0,3).map(v=>{
    const nature=/^résidentiel$/i.test(v.usage)?'Habitation':/^agricole/i.test(v.usage)?'Bâtiment agricole':
      /^annexe$/i.test(v.usage)?'Annexe':'Bâtiment';
    const hauteur=v.hauteur && v.hauteur>0?' · hauteur '+Math.round(v.hauteur)+' m':'';
    const cote=vue?coteVoisin(vue,v):'';
    return nature+' · '+v.distance+' m au '+v.direction+hauteur+(cote?' · '+cote:'');
  });
}

export function interetVue(scene:Reference) {
  const f=scene.facade;
  const fenetres=f?.reperes.filter(r=>r.rang!=='porte').length ?? 0;
  const batiment=scene.labels.some(l=>/^(house|home|facade|building|cottage)$/i.test(l));
  return (f?.auto?18:fenetres>=2?8:0)+(batiment?6:0);
}
