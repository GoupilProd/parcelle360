import {test} from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {existsSync} from 'node:fs';

const hook=registerHooks({resolve(id,ctx,next) {
  if(id.startsWith('.') && ctx.parentURL?.includes('/src/') && existsSync(new URL(id+'.ts',ctx.parentURL)))
    return next(id+'.ts',ctx);
  return next(id,ctx);
}});
const {rapprocher,examiner}=await import('../src/geo/rapprochement.ts');
hook.deregister();

const maison=(id,score=50)=>({parcel:{idu:id},score,niveau:'proche',
  criteres:[{nom:'Terrain',etat:'proche'},{nom:'Classe énergie',etat:'proche'}]});
const image=(x=.45,mur='brique')=>({jpeg:'',labels:[],details:{mur},facade:{
  auto:true,complete:false,reperes:[.15,x,.85].map(x=>({x,y:.7,rang:0}))}});
const vue=(id,scene=image())=>({scene,photo:{id,thumb:'https://test.invalid/'+id,distance:23,angle:12,champ:80}});
const dossier=(...vues)=>({vues,statut:'ok'});
const liste=[maison('a',51),maison('b'),maison('c'),maison('d',49)];
const base=()=>new Map(liste.map(({parcel:{idu}})=>[idu,dossier(vue(idu,image(idu==='d'?.45:.66)))]));
const ordre=rows=>rows.map(l=>l.c.parcel.idu).join('');
test('Une piste peut entrer dans les trois premières sans modifier la recherche initiale',()=>{
  const initial=JSON.stringify(liste);
  const r=rapprocher(liste,[image()],base());
  assert.equal(ordre(r),'dabc');
  assert.equal(r[0].bonus,3);
  assert.deepEqual(r[0].accords,['Terrain','Classe énergie']);
  assert.equal(JSON.stringify(liste),initial);
  assert.equal(ordre(rapprocher(liste,[],new Map())),'abcd');
});
test('Album répété, vues répétées et recoupements sur deux angles distincts',()=>{
  const d=base();
  d.get('d').vues.push(vue('e'));
  assert.equal(rapprocher(liste,[image(),image()],d)[0].bonus,3);
  d.set('d',dossier(vue('d',image(.45,null)),vue('e',image(.66))));
  assert.equal(ordre(rapprocher(liste,[image()],d)),'abcd');
});
test('Couverture absente, vue de dos, vue commune ou lecture incomplète empêchent un dépassement',()=>{
  for (const modifier of [
    d=>d.delete('b'),d=>d.get('b').statut='partiel',d=>d.get('b').vues[0].photo.angle=69,
    d=>d.get('b').vues[0].photo.thumb=vue('d').photo.thumb,
    d=>d.get('d').vues[0].photo.id='a',d=>d.get('d').vues[0].photo.angle=null,
    d=>d.get('d').vues[0].scene.facade.auto=false
  ]) {
    const d=base();modifier(d);
    assert.equal(ordre(rapprocher(liste,[image()],d)),'abcd');
  }
});
test('Une contradiction énergétique, un score éloigné ou des ex æquo tronqués restent prioritaires',()=>{
  for (const patch of [{criteres:[{nom:'DPE',etat:'a_verifier'}]},{score:25},{exAequo:10},{niveau:'insuffisant'}]) {
    const l=structuredClone(liste);
    Object.assign(l[3],patch);
    const r=rapprocher(l,[image()],base());
    assert.equal(ordre(r),'abcd');
    assert.equal(r[1].egalite,2);
  }
});
test('Un garage supposé ne confirme pas une annexe, une toiture rejetée ne compte pas',()=>{
  const l=[{...maison('a'),plan:{annexes:['au sud'],couverture:['tuiles']}}];
  const photo={...image(),indice:'garage',choix:'incertain',toiture:{materiau:'ardoises'},confirme:false};
  const [a]=rapprocher(l,[photo],new Map());
  assert.deepEqual(a.contexte,[]);
  assert.deepEqual(a.verifier,[]);
  const [b]=rapprocher(l,[{...photo,choix:'garage',confirme:true}],new Map());
  assert.match(b.contexte[0],/usage inconnu/);
  assert.deepEqual(b.verifier,['couverture IGN']);
});
test('Le lot est borné, les vues partagées sont lues une fois et les JPEG ne restent pas',async()=>{
  let lectures=0;
  const r=await examiner(Array.from({length:10},(_,i)=>maison(String(i))),
    async()=>['a','b','c'].map(k=>vue(k).photo),
    async()=>{lectures++;return {...image(),jpeg:'non conservé'};},()=>true,()=>{});
  assert.equal(r.size,6);
  assert.equal(lectures,2);
  assert.equal(r.get('0').vues[0].scene.jpeg,'');
});
test('Annulation et pannes restent distinctes des quartiers sans couverture',async()=>{
  let actif=true;
  const r=await examiner(liste,async c=>{
    if (c.parcel.idu==='a') throw Error();
    return c.parcel.idu==='b'?[]:[vue('c').photo,vue('d').photo];
  },async p=>{if(p.id==='c') throw Error();return image();},()=>true,()=>{});
  assert.deepEqual([...r.values()].map(v=>v.statut),['erreur','absent','partiel','partiel']);
  assert.equal(await examiner(liste,async()=>[vue('c').photo],async()=>{actif=false;return image();},()=>actif,()=>{}),null);
});
test('Une adresse publiée ne peut pas être dépassée par un bonus photo',()=>{
  assert.equal(ordre(rapprocher(liste,[image()],base(),'a')),'abcd');
});
