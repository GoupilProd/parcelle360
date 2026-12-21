import type { Candidate } from '../api/annonce';
import type { Reference } from './scenePhoto';
import type { VueRue } from './streetView';
import { axesVisibles } from './facade';
import { traits,equipement } from './signature';
import { relever,noms } from './abords';

export const limiteVisuelle=6;
export type Observation={photo:VueRue;scene:Reference};
export type Dossier={vues:Observation[];statut:'ok'|'absent'|'erreur'|'partiel'};
export type Dossiers=Map<string,Dossier>;

function comparerImages(a:Reference,b:Reference) {
  const x=axesVisibles(a.facade), y=axesVisibles(b.facade);
  const comparable=!!x && !!y;
  const aligne=comparable && x.length===y.length &&
    x.every((p,i)=>p.rang===y[i].rang && Math.abs(p.x-y[i].x)<=.12);
  const communs:string[]=[], ecarts:string[]=[];
  if (aligne) communs.push(x.length+' fenêtres disposées de façon similaire');
  else if (comparable) ecarts.push('ouvertures visibles différentes');
  const t=traits(a),u=traits(b);
  let distinctif=false;
  for (const k of ['Façade','Toiture','Forme du toit','Détail du toit'] as const) {
    if (!t[k] || !u[k]) continue;
    if (t[k]===u[k]) {
      communs.push(k.toLowerCase()+' · '+t[k]);
      distinctif=true;
    } else ecarts.push(k.toLowerCase()+' à vérifier');
  }
  const e=equipement(a);
  if (e && e===equipement(b)) communs.push(e);
  const abords=relever(b);
  for (const tag of relever(a)) if (abords.has(tag)) {
    communs.push(noms[tag]);
    if (['bord_portail','bord_muret','sol_gravier'].includes(tag)) distinctif=true;
  }
  return {communs,ecarts,comparable,fort:aligne && distinctif && !ecarts.length};
}

function bilan(c:Candidate,album:Reference[],d?:Dossier) {
  const accords=c.criteres.filter(k=>k.etat==='proche').map(k=>k.nom);
  const verifier=c.criteres.filter(k=>k.etat==='a_verifier').map(k=>k.nom);
  const inconnus=c.criteres.filter(k=>k.etat==='inconnu').map(k=>k.nom);
  const contexte:string[]=[];
  const toits=new Set(album.flatMap(p=>p.confirme && p.toiture?.materiau?[p.toiture.materiau]:[]));
  const ign=c.plan?.couverture.filter(t=>t!=='autre matériau')??[];
  if (toits.size===1 && ign.length && !toits.has('chaume')) {
    const ok=ign.some(t=>toits.has(t) || (t==='zinc ou aluminium' && toits.has('métal')));
    (ok?contexte:verifier).push(ok?'couverture compatible avec l’IGN':'couverture IGN');
  } else if (toits.size>1) verifier.push('matériaux différents dans l’album');
  if (album.some(p=>p.indice==='annexe' || (p.choix!=='incertain' && (p.indice==='abri'||p.indice==='garage')))) {
    if (c.plan?.annexes?.length) contexte.push('annexe '+c.plan.annexes.join(', ')+' · usage inconnu');
    else if (c.secondaire && c.secondaire>0) contexte.push('autre emprise de '+Math.round(c.secondaire)+' m² · usage inconnu');
  }
  return {accords,verifier,inconnus,contexte,statut:d?.statut};
}

function oriente(v:VueRue) {
  return v.angle!==null && v.angle<=Math.min(30,(v.champ??60)/2) && v.distance<=50;
}

// Le meilleur couple est conservé. Additionner les doublons favoriserait les grands albums.
function meilleur(album:Reference[],d:Dossier|undefined,partage:(v:VueRue)=>boolean) {
  const essais=album.flatMap((p,i)=>(d?.vues??[]).map(({photo,scene})=>{
    const indices=comparerImages(p,scene);
    const commun=partage(photo);
    const exploitable=!commun && oriente(photo) && indices.comparable;
    return {...indices,photo,numero:i+1,commun,exploitable,appui:exploitable && indices.fort};
  }));
  const valeur=(e:typeof essais[number])=>Number(e.appui)*100+Number(e.exploitable)*20+e.communs.length;
  return essais.sort((a,b)=>valeur(b)-valeur(a))[0] as typeof essais[number]|undefined;
}

export function rapprocher(liste:Candidate[],album:Reference[],dossiers:Dossiers,publishedId?:string|null) {
  const sources=new Map<string,Set<string>>();
  for (const c of liste) for (const {photo} of dossiers.get(c.parcel.idu)?.vues??[]) {
    for (const key of [photo.id,photo.thumb]) {
      if (!sources.has(key)) sources.set(key,new Set());
      sources.get(key)!.add(c.parcel.idu);
    }
  }
  const partage=(photo:VueRue)=>[photo.id,photo.thumb].some(k=>(sources.get(k)?.size??0)>1);
  const lignes=liste.map((c,i)=>{
    const dossier=dossiers.get(c.parcel.idu);
    const vue=meilleur(album,dossier,partage);
    const base=bilan(c,album,dossier);
    const tronque=(c.exAequo??1)>liste.filter(v=>v.score===c.score).length;
    return {...base,c,i,vue,tronque};
  });
  // Un bonus exploratoire borné. Aucun dépassement d’une piste non comparable.
  const marge=3;
  const tries=lignes.map(l=>{
    const rivaux=lignes.filter(v=>Math.abs(v.c.score-l.c.score)<=marge);
    const autorise=l.vue?.appui && !l.verifier.length && l.c.niveau!=='insuffisant' &&
      rivaux.length>1 && rivaux.every(v=>v.c.parcel.idu!==publishedId && v.vue?.exploitable && v.statut==='ok' && !v.tronque);
    return {...l,bonus:autorise?marge:0};
  });
  const total=(l:typeof tries[number])=>l.c.score+l.bonus;
  tries.sort((a,b)=>total(b)-total(a) || a.i-b.i);
  return tries.map(l=>{
    const egalite=tries.filter(v=>total(v)===total(l)).length;
    return {...l,egalite:Math.max(egalite,l.tronque?(l.c.exAequo??1):1)};
  });
}

// Une image de rue partagée est analysée une seule fois et ne départage jamais deux biens.
export async function examiner(liste:Candidate[],chercher:(c:Candidate)=>Promise<VueRue[]>,
  lire:(v:VueRue)=>Promise<Reference>,actif:()=>boolean,progression:(n:number)=>void) {
  const dossiers:Dossiers=new Map();
  const cache=new Map<string,Promise<Reference>>();
  for (const c of liste.slice(0,limiteVisuelle)) {
    if (!actif()) return null;
    progression(dossiers.size+1);
    const id=c.parcel.idu;
    let photos:VueRue[];
    try { photos=(await chercher(c)).slice(0,2); }
    catch { dossiers.set(id,{vues:[],statut:'erreur'}); continue; }
    const vues:Observation[]=[];
    for (const photo of photos) {
      if (!actif()) return null;
      try {
        const promise=cache.get(photo.thumb)??lire(photo);
        cache.set(photo.thumb,promise);
        const scene=await promise;
        if (!actif()) return null;
        vues.push({photo,scene:{...scene,jpeg:''}});
      } catch { /* L’autre prise de vue peut rester exploitable. */ }
    }
    dossiers.set(id,{vues,statut:!photos.length?'absent':!vues.length?'erreur':
      vues.length<photos.length?'partiel':'ok'});
  }
  return actif()?dossiers:null;
}
