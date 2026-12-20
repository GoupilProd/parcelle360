import test from 'node:test';
import assert from 'node:assert/strict';
import { avecEgalites, concordants, autreIndice, surface } from '../src/geo/heritage.ts';

test('Un critère inconnu ne compte ni pour ni contre une piste',()=>{
  const score=(...states)=>concordants({criteres:states.map(etat=>({etat}))});
  assert.deepEqual(score('inconnu'),{ok:0,total:0,fraction:null});
  assert.deepEqual(score('proche','inconnu','ecart'),{ok:1,total:2,fraction:0.5});
});
test('Le comparateur garde deux pistes distinctes après exclusion',()=>{
  assert.equal(autreIndice(1,0,1),-1);
  assert.equal(autreIndice(2,1,1),0);
  assert.equal(autreIndice(2,0,2),1);
  assert.equal(autreIndice(3,0,2),2);
});
test('Une surface absente se distingue de zéro',()=>{
  assert.equal(surface(null),'—');
  assert.equal(surface(0),'0 m²');
  assert.equal(surface(48.5),'48,5 m²');
});

test('Le groupe à égalité inclut aussi les pistes hors écran, sans changer l’ordre',()=>{
  const liste = [{score:23,id:'B'}, ...Array.from({length:22},(_,i)=>({score:20,id:String(i)}))];
  const visible = avecEgalites(liste).slice(0,20);
  assert.equal(visible[0].exAequo,1);
  assert.equal(visible[19].exAequo,22);
  assert.deepEqual(visible.map(c=>c.id),liste.slice(0,20).map(c=>c.id));
});
