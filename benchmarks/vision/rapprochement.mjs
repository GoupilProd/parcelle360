// Exécution locale, sans requête réseau. Ne publier que les totaux.
import {registerHooks} from 'node:module';
import {existsSync} from 'node:fs';
import {createInterface} from 'node:readline';
import {proposerFacade} from '../../src/geo/facade.ts';
import {indiceScene} from '../../src/geo/scenePhoto.ts';
import {analyserToit} from '../../src/geo/toiture.ts';
import {lireDetails,scoresPrincipaux} from '../../src/geo/signature.ts';
import {lireAbords} from '../../src/geo/abords.ts';

const hook=registerHooks({resolve(id,ctx,next) {
  if(id.startsWith('.') && ctx.parentURL?.includes('/src/') && existsSync(new URL(id+'.ts',ctx.parentURL)))
    return next(id+'.ts',ctx);
  return next(id,ctx);
}});
const {rapprocher,limiteVisuelle}=await import('../../src/geo/rapprochement.ts');
hook.deregister();

function decrire({scores,boxes}) {
  const centre=scoresPrincipaux(scores);
  const indice=indiceScene(centre),toiture=analyserToit(centre);
  const details=lireDetails(scores,indice,!!(toiture.materiau||toiture.silhouette));
  return {jpeg:'',labels:[],indice,toiture,details,abords:lireAbords(scores),facade:proposerFacade(boxes)};
}

const lignes=[];
for await (const line of createInterface({input:process.stdin})) if (line.trim()) lignes.push(JSON.parse(line));
if (!lignes.length) throw Error('Aucun cas fourni');
if (process.argv.includes('--paires')) {
  const photos=lignes.map(decrire);
  const stats={paires:0,comparables:0,concordancesFortes:0};
  // Géométrie favorable simulée pour isoler le comportement du comparateur d’images.
  const c={score:50,parcel:{idu:'A'},criteres:[],niveau:'proche'};
  for(let i=0;i<photos.length;i++) for(let j=i+1;j<photos.length;j++){
    const photo={id:'vue',thumb:'image',distance:20,angle:0,champ:80};
    const d=new Map([['A',{statut:'ok',vues:[{scene:photos[j],photo}]}]]);
    const [r]=rapprocher([c],[photos[i]],d);
    stats.paires++;
    if(r.vue.exploitable) stats.comparables++;
    if(r.vue.appui) stats.concordancesFortes++;
  }
  console.log(stats);
} else {
  const stats={cas:0,horsListe:0,avant3:0,apres3:0,entrees:0,sorties:0,ordreModifie:0,egalitesAuSeuil:0};
  const deja=new Set();
  for(const {cible,candidats,album,dossiers,publishedId} of lignes) {
    if (!cible || deja.has(cible) || !Array.isArray(album) || !Array.isArray(candidats)) throw Error('Cas invalide ou cible dupliquée');
    deja.add(cible);
    const inclus=new Set(candidats.slice(0,limiteVisuelle).map(v=>v.parcel.idu));
    const donnees=new Map(Object.entries(dossiers).filter(([id])=>inclus.has(id))
      .map(([id,v])=>[id,{...v,vues:v.vues.slice(0,2)}]));
    const tri=rapprocher(candidats,album,donnees,publishedId);
    const avant=candidats.findIndex(c=>c.parcel.idu===cible);
    const apres=tri.findIndex(l=>l.c.parcel.idu===cible);
    stats.cas++;
    if(avant===-1) stats.horsListe++;
    const a=avant>=0 && avant<3, b=apres>=0 && apres<3;
    if(a) stats.avant3++;
    if(b) stats.apres3++;
    if(!a && b) stats.entrees++;
    if(a && !b) stats.sorties++;
    if(tri.some((l,i)=>i!==l.i)) stats.ordreModifie++;
    if(tri[2] && (tri[2].tronque || (tri[3] && tri[2].c.score+tri[2].bonus===tri[3].c.score+tri[3].bonus))) stats.egalitesAuSeuil++;
  }
  console.log(stats);
}
