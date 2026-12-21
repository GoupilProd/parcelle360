import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Buffer} from 'node:buffer';
import {comparerAbords,lireAbords} from '../src/geo/abords.ts';
import {scoresPrincipaux} from '../src/geo/signature.ts';
import {lireVoirie,decrireVoirie} from '../src/geo/voirie.ts';

const fichier=JSON.parse(readFileSync('modules/lecture/android/src/main/assets/abords-clip.json','utf8'));
const base={interieur:.16,...Object.fromEntries(Object.keys(fichier).map(k=>[k,.18]))};
const photo=(labels=[],abords=[])=>({labels,abords});
test('Les vecteurs du décor restent séparés de la reconnaissance des bâtiments',()=>{
  assert.equal(Object.keys(fichier).length,17);
  for (const v of Object.values(fichier)) assert.equal(Buffer.from(v,'base64').length,512);
  assert.deepEqual(scoresPrincipaux({...base,garage:.3}),{interieur:.16,garage:.3});
  assert.deepEqual(lireAbords({...base,bord_portail:.31,sol_trottoir:.30}),['bord_portail','sol_trottoir']);
});
test('Une famille ambiguë ou invalide reste silencieuse, de même qu’un intérieur',()=>{
  assert.deepEqual(lireAbords({...base,bord_portail:.31,bord_cloture:.305}),[]);
  assert.deepEqual(lireAbords({...base,bord_portail:.31,bord_autre:NaN}),[]);
  assert.deepEqual(lireAbords({...base,sol_fosse:.32,interieur:.34}),[]);
  assert.deepEqual(lireAbords({bord_portail:.34}),[]);
});
test('Aucune haie ou allée sur la seule suggestion du modèle de scène',()=>{
  assert.deepEqual(comparerAbords(photo([],['bord_haie','sol_allee'])),[]);
  assert.deepEqual(comparerAbords(photo(['hedge','driveway'],['bord_haie'])),['Annonce · haie, allée']);
});
test('Les recoupements restent rattachés à la bonne vue sans doublon ni identification',()=>{
  const a=photo(['person','Fence','fence','text','car','tree'],['bord_cloture','sol_gravier']);
  assert.deepEqual(comparerAbords(a,photo(['fence','gate']),[photo(['tree'])]),[
    'Sur les deux vues · clôture','Annonce et autre vue de rue · végétation arborée',
    'Annonce · chemin en gravier','Vue de rue · portail']);
  assert.deepEqual(comparerAbords(photo(['text','person','car'])),[]);
});
const cible=[0,0];
const segment=(id,pts,props={})=>({id,properties:{nature:'Route à 1 chaussée',etat_de_l_objet:'En service',
  fictif:false,position_par_rapport_au_sol:'0',nombre_de_voies:2,largeur_de_chaussee:4.5,...props},
  geometry:{type:'LineString',coordinates:pts.map(([x,y])=>[x/111320,y/110540,3])}});
test('Distance au segment, pas à ses extrémités, et exclusion du pont et du sentier',()=>{
  const r=lireVoirie(cible,[segment('a',[[-50,12],[50,12]]),segment('b',[[0,1],[0,20]],{position_par_rapport_au_sol:1}),
    segment('c',[[0,3],[20,3]],{nature:'Sentier'})]);
  assert.deepEqual(r,{distance:12,largeur:4.5,voies:2,carrefour:null});
  assert.match(decrireVoirie(r),/4,5 m.*2 voies/);
});
test('Seules trois branches au sol reliées donnent un carrefour possible',()=>{
  const a=segment('a',[[0,10],[0,30]]),b=segment('b',[[0,10],[20,10]]),c=segment('c',[[-15,10],[0,10]]);
  assert.equal(lireVoirie(cible,[a,b,c]).carrefour,10);
  assert.equal(lireVoirie(cible,[a,b,b,segment('d',[[0,10],[0,35]])]).carrefour,null);
  assert.equal(lireVoirie(cible,[a,b,segment('e',[[-10,12],[10,12]])]).carrefour,null);
});
test('Données absentes et tronçons invalides ne produisent ni largeur ni nombre de voies fictifs',()=>{
  assert.equal(lireVoirie(cible,[{},segment('a',[[44,0],[90,0]]),segment('b',[[NaN,0],[10,0]])]),null);
  const r=lireVoirie(cible,[segment('f',[[4,0],[10,2]],{nombre_de_voies:0,largeur_de_chaussee:null})]);
  assert.equal(decrireVoirie(r),'Axe routier à environ 4 m');
});
test('La voirie IGN incomplète reste indisponible et la requête ne contient aucune photo',async()=>{
  const {registerHooks}=await import('node:module');
  const {existsSync}=await import('node:fs');
  const hook=registerHooks({resolve(id,ctx,next) {
    if(id.startsWith('.') && ctx.parentURL?.includes('/src/') && existsSync(new URL(id+'.ts',ctx.parentURL)))
      return next(id+'.ts',ctx);
    return next(id,ctx);
  }});
  const original=globalThis.fetch;
  try {
    const {voirieProche}=await import('../src/api/voirieAbords.ts');
    let total=1;
    globalThis.fetch=async (url,options)=>{
      const u=new URL(url);
      assert.equal(u.hostname,'data.geopf.fr');
      assert.equal(u.searchParams.get('TYPENAMES'),'BDTOPO_V3:troncon_de_route');
      assert.equal(options.body,undefined);
      return Response.json({totalFeatures:total,features:[segment('r',[[-3,8],[4,8]])]});
    };
    const charger=()=>voirieProche(cible,new AbortController().signal);
    assert.equal((await charger()).distance,8);
    total=3;
    await assert.rejects(charger,/incomplète/);
  } finally {globalThis.fetch=original;hook.deregister();}
});
test('Une façade avec ouvertures ne suffit pas pour suggérer une clôture',()=>{
  const p={...photo([],['bord_cloture']),facade:{reperes:[{rang:0},{rang:0}]}};
  assert.deepEqual(comparerAbords(p),[]);
  assert.deepEqual(comparerAbords({...p,labels:['Fence']}),['Annonce · clôture']);
});
