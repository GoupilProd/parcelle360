import {comparaisonPhoto} from '../src/geo/indicesPhoto.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {collecter} from '../src/geo/pagesCadastre.ts';

test('La cible au-delà du premier lot est prioritaire et dédoublonnée',async()=>{
  const base=Array.from({length:901},(_,i)=>({idu:String(i),surface:i===900?500:499}));
  const result=await collecter(499,501,500,async(a,b,index)=>{
    const tous=base.filter(p=>p.surface>=a&&p.surface<=b);
    const lots=tous.slice(index,index+750);
    return {lots,brut:lots.length,fin:index+lots.length===tous.length};
  });
  assert.equal(result.parcelles.length,901);
  assert.equal(result.parcelles[750].idu,'900');
  assert.equal(result.complete,true);
});
test('Une coupure ou un budget épuisé conserve un résultat partiel',async()=>{
  for(const budget of [1,5]){
    const r=await collecter(50,60,55,async(a)=>{
      if(a!==50) throw Error('coupure');
      return {lots:[{idu:'x'}],brut:1,fin:false};
    },budget);
    assert.deepEqual(r,{parcelles:[{idu:'x'}],complete:false});
  }
});
test('Une page répétée ne bloque pas la recherche',async()=>{
  let n=0;
  const r=await collecter(50,50,50,async()=>{
    n++;
    return {lots:[{idu:'x'}],brut:1,fin:false};
  });
  assert.equal(r.complete,false);
  assert.equal(n,2);
});

test('Un arbre et une maison ne suffisent pas à reconnaître la façade',()=>{
  assert.match(comparaisonPhoto(['tree','house'],['Home','Tree']),/éléments courants/);
  assert.match(comparaisonPhoto(['Roof','House','Balcony'],['house','roof','balcony']),/toiture, balcon/);
  assert.match(comparaisonPhoto(['person'],['person']),/Aucun/);
});

test('ADEME · pages, dédoublonnage et contrôle des contours',async t=>{
  const {registerHooks}=await import('node:module');
  const {existsSync}=await import('node:fs');
  const hooks=registerHooks({resolve(id,ctx,next){
    if(id.startsWith('.') && ctx.parentURL?.includes('/src/') && existsSync(new URL(id+'.ts',ctx.parentURL))) return next(id+'.ts',ctx);
    return next(id,ctx);
  }});
  const {associer,diagnosticsAnnonce}=await import('../src/api/diagnosticsAnnonce.ts');
  hooks.deregister();
  const next='https://data.ademe.fr/data-fair/api/v1/datasets/dpe03existant/lines?page=2';
  const d={numero_dpe:'a',code_insee_ban:'35000',numero_voie_ban:'8',type_batiment:'maison',_geopoint:'48.001,-1.501'};
  const pages=[{results:[d],next,total:2},{results:[d],total:2},{results:[d],next:'https://example.org/',total:2}];
  t.mock.method(globalThis,'fetch',async()=>Response.json(pages.shift()));
  const r=await diagnosticsAnnonce('35000');
  assert.equal(r.liste.length,1);
  assert.equal(r.partiel,false);
  assert.equal((await diagnosticsAnnonce('35000')).partiel,true);
  const p={idu:'01',geometry:{type:'Polygon',coordinates:[[[-1.503,48],[-1.499,48],[-1.499,48.002],[-1.503,48.002],[-1.503,48]]]}};
  assert.equal(associer(r.liste,[p]).get('01').id,'a');
  assert.equal(associer(r.liste,[p,{...p,idu:'02'}]).size,0);
});
