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
