import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Buffer} from 'node:buffer';
import {signature,tonFacade,lireDetails,scoresPrincipaux} from '../src/geo/signature.ts';
import {planBati} from '../src/geo/planBati.ts';
import {indiceScene} from '../src/geo/scenePhoto.ts';
import {analyserToit} from '../src/geo/toiture.ts';

const lire=nom=>JSON.parse(readFileSync('modules/lecture/android/src/main/assets/'+nom+'-clip.json','utf8'));
const base=lire('indices'), extras=lire('details');
const scores=Object.fromEntries(Object.keys({...base,...extras}).map(k=>[k,.15]));
const photo={labels:[],jpeg:'a'};
test('Les repères supplémentaires laissent inchangés les indices historiques',()=>{
  assert.equal(Object.keys(extras).length,13);
  for(const s of Object.values(extras)) assert.equal(Buffer.from(s,'base64').length,512);
  const c=scoresPrincipaux({...scores,maison:.31,mur_pierre:.35,droite_abri:.39,bassin_x:.5});
  assert.equal(Object.keys(c).length,21);
  assert.equal(indiceScene(c),'maison');
  assert.equal(analyserToit({...c,toit_ardoise:.34}).materiau,'ardoises');
});
test('Indécision, absence de toit, intérieur et données non finies',()=>{
  const s={...scores,maison:.28,detail_cheminee:.305,detail_velux:.30,teinte_gris:.32,mur_brique:.31};
  assert.equal(lireDetails(s,'maison',false).relief,undefined);
  assert.equal(lireDetails(s,'maison',false).teinte,undefined);
  assert.equal(lireDetails(s,'maison',true).teinte,'gris foncé');
  assert.equal(lireDetails({...s,detail_velux:.34},'maison',true).relief,'fenêtre de toit');
  assert.deepEqual(lireDetails({...s,interieur:.32},null,true),{});
  assert.deepEqual(lireDetails({...s,abri:NaN},null,true),{});
});
test('Position dans la photo seulement en cas de contraste latéral net',()=>{
  const s={...scores,garage:.32,gauche_garage:.35,droite_garage:.2};
  assert.equal(lireDetails(s,'garage',false).cote,'gauche');
  assert.equal(lireDetails({...s,droite_garage:.31},'garage',false).cote,undefined);
  const p={...scores,piscine:.34,gauche_piscine:.22,droite_piscine:.34};
  assert.equal(lireDetails(p,'piscine',false).cote,undefined);
  assert.equal(lireDetails({...p,bassin_x:.52},'piscine',false).cote,'centre');
  assert.equal(lireDetails({...p,bassin_x:.22},'piscine',false).cote,undefined);
  assert.equal(lireDetails({...p,bassin_x:.76},'piscine',false).cote,'droite');
});
test('Ton majoritaire sur deux ouvertures au moins, sans compter la porte',()=>{
  const vue=(tons)=>({facade:{reperes:[...tons.map(ton=>({ton,rang:0})),{ton:1,rang:'porte'}]}});
  assert.equal(tonFacade(vue([1])),undefined);
  assert.equal(tonFacade(vue([1,1,2])),'clair');
  assert.equal(tonFacade(vue([1,1,2,2])),undefined);
});
test('Album distinct de la vue sélectionnée, corrections prioritaires et vue effacée',()=>{
  const a={...photo,labels:['brick'],toiture:{materiau:'ardoises'},confirme:false};
  const b={...photo,jpeg:'b',indice:'garage',choix:'incertain'};
  const c={...photo,jpeg:'c',indice:'piscine',details:{cote:'centre'}};
  const lignes=signature([a,b,c],0,{...photo,details:{mur:'pierre'}}).join(' ');
  assert.match(lignes,/brique.*pierre.*photo 3 au centre/);
  assert.doesNotMatch(lignes,/garage|ardoises/);
  assert.deepEqual(signature([b],0),[]);
  assert.deepEqual(signature([],0,a),[]);
  assert.deepEqual(signature([a],0,a),['Façade · brique · indice commun côté rue']);
});
test('Le cap IGN de l’annexe reste indépendant du côté photographié',()=>{
  const bat=(x,y,usage,surface)=>({usage,surface,geometry:{type:'Polygon',coordinates:[
    [[x,y],[x+5,y],[x+5,y+5],[x,y+5],[x,y]].map(([u,v])=>[u/111320,v/111320])]}});
  const m=bat(0,0,'Résidentiel',100),a=bat(0,10,'Annexe',25);
  const plan=planBati([m,a,bat(10,0,'Annexe',25),bat(0,-10,'Indifférencié',25)]);
  assert.deepEqual(plan.annexes,['au nord','à l’est']);
  assert.equal(planBati([m,m,a]),null);
  const lignes=signature([{...photo,indice:'garage',details:{cote:'gauche'}}],0,undefined,plan);
  assert.match(lignes.join(' '),/photo 1 à gauche.*IGN.*au nord.*usage inconnu/);
});
test('Un équipement partagé ne cumule pas les photos et ne transforme pas une hypothèse en confirmation',()=>{
  const p={...photo,indice:'piscine'};
  const lignes=signature([p,{...p,jpeg:'b'}],0,p);
  assert.deepEqual(lignes,['Piscine · photo 1, photo 2 · indice commun côté rue']);
  assert.deepEqual(signature([p],0),['Piscine · photo 1']);
  assert.deepEqual(signature([{...photo,labels:['brick'],details:{mur:'pierre'}}],0),[]);
});
