import {test} from 'node:test';
import assert from 'node:assert/strict';
import {catalogueRue,selectionRue,analyserVues,choisirPhotoRue} from '../src/geo/streetView.ts';
import {interetVue,voisinsProches,coteVoisin,contexte} from '../src/geo/voisinage.ts';

const cible=[0,0];
const pt=(x,y)=>[x/111320,y/110540];
const vue=(id,x,y,az,champ=80)=>({
  id,geometry:{type:'Point',coordinates:pt(x,y)},assets:{thumb:{href:'https://panoramax.ign.fr/'+id}},
  properties:{'view:azimuth':az,'pers:interior_orientation':{field_of_view:champ}},
});
const selection=(...features)=>selectionRue(catalogueRue(features,cible));
test('Le comparateur écarte les prises de dos et les doublons sans modifier l’aperçu classique',()=>{
  const dos=vue('dos',0,-6,180), face=vue('face',0,-12,359);
  const items=[dos,face,vue('bis',0,-13,1),vue('face',-16,0,90),vue('est',17,0,270)];
  assert.equal(choisirPhotoRue(items,cible).id,'dos');
  assert.deepEqual(selection(...items).map(v=>v.id),['face','est']);
  assert.equal(selection(face)[0].angle,1);
  assert.deepEqual(selection(dos),[]);
});
test('Les angles variés sont privilégiés et trois vues suffisent',()=>{
  const v=selection(vue('a',0,-10,0),vue('b',0,-15,0),vue('c',19,0,270),vue('d',0,21,180));
  assert.deepEqual(v.map(x=>x.id),['a','c','d']);
});
test('Azimut manquant, panorama, métadonnées invalides ou privées',()=>{
  const sans=vue('a',0,9,undefined,null);
  const sphere=vue('b',0,-10,180,360);
  const prive=vue('c',30,0,270);
  prive.properties['geovisio:visibility']='private';
  const v=selection(sans,sphere,prive,null,{},vue('loin',120,0,270));
  assert.equal(v.length,2);
  assert.ok(v.every(p=>p.angle===null));
  assert.equal(selection(vue('a',0,9,0,40)).length,0);
});
test('Les pannes restent locales et une façade exploitable peut prendre la priorité',async()=>{
  const v=selection(vue('a',0,-10,0),vue('b',-16,0,90),vue('c',19,0,270));
  const premier=[];
  const prises=await analyserVues(v,async p=>{
    if (p.id==='b') throw Error('image indisponible');
    return {labels:[],facade:p.id==='c'?{auto:true,reperes:[]}:undefined};
  },interetVue,()=>true,p=>premier.push(p.photo.id));
  assert.deepEqual(premier,['a']);
  assert.deepEqual(prises.map(p=>p.photo.id),['c','a']);
});
test('Une sélection quittée ne déclenche pas la lecture suivante',async()=>{
  let n=0;
  const vues=selection(vue('a',0,-10,0),vue('b',-16,0,90));
  assert.deepEqual(await analyserVues(vues,async()=>++n,()=>0,()=>n===0),[]);
  assert.equal(n,1);
});
test('Voisins distincts dans les 40 m et côtés relatifs au regard vers le nord',()=>{
  const f=(id,x,y)=>({id,point:pt(x,y),usage:'Agricole',hauteur:7});
  const v=voisinsProches(cible,[f('est',8,0),f('ouest',-9,0),f('est',8,0),f('loin',50,0),f('nan',NaN,5)]);
  assert.deepEqual(v.map(p=>p.direction),['est','ouest']);
  const [sud]=selection(vue('s',0,-20,0));
  const [nord]=selection(vue('n',0,20,180));
  assert.equal(coteVoisin(sud,v[0]),'à droite');
  assert.equal(coteVoisin(nord,v[0]),'à gauche');
  assert.equal(coteVoisin({...sud,champ:null},v[1]),'');
  assert.equal(coteVoisin(sud,f('masque',0,-9)),'masque possible');
  assert.equal(coteVoisin(sud,f('hors',22,-19)),'');
  assert.match(contexte(sud,v)[0],/agricole.*8 m.*est.*7 m.*droite/);
});

test('Les requêtes distinguent les deux emprises et isolent les réponses IGN tronquées',async()=>{
  const {registerHooks}=await import('node:module');
  const {existsSync}=await import('node:fs');
  const hook=registerHooks({resolve(id,ctx,next) {
    if(id.startsWith('.') && ctx.parentURL?.includes('/src/') && existsSync(new URL(id+'.ts',ctx.parentURL)))
      return next(id+'.ts',ctx);
    return next(id,ctx);
  }});
  const original=globalThis.fetch;
  try {
    const {anglesRue}=await import('../src/api/panoramax.ts');
    const {batimentsVoisins}=await import('../src/api/annonce.ts');
    const requetes=[];
    const carre=x=>({type:'Polygon',coordinates:[[[x,0],[x+5,0],[x+5,5],[x,5],[x,0]].map(([u,v])=>pt(u,v))]});
    let total=3;
    globalThis.fetch=async url=>{
      const u=new URL(url);
      if (u.hostname==='api.panoramax.xyz') {
        const largeur=Math.round(Number(u.searchParams.get('bbox').split(',')[2])*111320);
        requetes.push(largeur);
        return Response.json({features:[vue('pres',0,-10,0),...(largeur===100?[vue('loin',-46,0,90)]:[])]});
      }
      assert.equal(u.hostname,'data.geopf.fr');
      return Response.json({numberMatched:total,features:[0,3,18].map(x=>({
        geometry:carre(x),id:String(x),properties:{usage_1:'Résidentiel',hauteur:6}
      }))});
    };
    assert.deepEqual((await anglesRue(cible)).map(p=>p.id),['pres','loin']);
    await anglesRue(cible);
    assert.deepEqual(requetes,[30,100]);
    const voisins=()=>batimentsVoisins(cible,{geometry:carre(0)},new AbortController().signal);
    assert.deepEqual((await voisins()).map(v=>v.id),['18']);
    total=4;
    assert.equal(await voisins(),null);
  } finally {globalThis.fetch=original;hook.deregister();}
});
