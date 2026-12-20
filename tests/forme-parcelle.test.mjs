import test from 'node:test';
import assert from 'node:assert/strict';
import { ordonnerVingt, compacite } from '../src/geo/formeParcelle.ts';
import { avecEgalites } from '../src/geo/heritage.ts';

const rect = (w,h) => ({type:'Polygon',coordinates:[[[0,0],[w,0],[w,h],[0,h],[0,0]]]});
const square = rect(.001,.001);
const long = {score:40,parcel:{idu:'A',geometry:rect(.01,.0001)}};
const compact = {score:40,parcel:{idu:'B',geometry:square}};

test('Compacité indépendante du sens et de l’échelle',()=>{
  const ring = [...square.coordinates[0]].reverse();
  for (const g of [square,rect(.002,.002),{type:'MultiPolygon',coordinates:[[ring]]}])
    assert.ok(Math.abs(compacite(g)-Math.PI/4)<1e-10);
});

test('Contour incomplet, dégénéré ou complexe sans indice',()=>{
  for (const g of [rect(0,.01),rect(NaN,.02),{...square,coordinates:[]},
    {...square,coordinates:[square.coordinates[0].slice(0,4)]},
    {...square,coordinates:[...square.coordinates,...square.coordinates]},
    {type:'MultiPolygon',coordinates:[square.coordinates,square.coordinates]}])
    assert.equal(compacite(g),null);
});

test('La forme départage les maisons sans changer la concordance ni les ex æquo',()=>{
  const compare = a => ordonnerVingt([a,compact],'maison',403)[0].parcel.idu;
  const sorted = ordonnerVingt(avecEgalites([long,compact]),'maison',403);
  assert.deepEqual(sorted.map(c=>[c.parcel.idu,c.score,c.exAequo]),[['B',40,2],['A',40,2]]);
  assert.equal(compare({...long,score:40.001}),'A');
  assert.equal(compare({...long,parcel:{...long.parcel,geometry:square}}),'A');
});

test('Tri historique pour les autres biens et en l’absence de terrain',()=>{
  for (const [type,t] of [['appartement',403],['terrain',403],[null,403],['maison',null],['maison',0]])
    assert.deepEqual(ordonnerVingt([long,compact],type,t),[long,compact]);
});

test('Une égalité au seuil ne modifie ni les vingt parcelles visibles ni le nombre d’ex æquo',()=>{
  const list = Array.from({length:20},(_,i)=>({...long,parcel:{...long.parcel,idu:'A'+String(i).padStart(2,'0')}}));
  const all = avecEgalites([...list,compact]);
  const result = ordonnerVingt(all,'maison',403);
  assert.deepEqual(result,all.slice(0,20));
  assert.ok(result.every(c=>c.exAequo===21));
  assert.equal(all.length,21);
});

test('Une surface potentiellement arrondie à la dizaine garde le classement initial',()=>{
  assert.deepEqual(ordonnerVingt([long,compact],'maison',400),[long,compact]);
});
