import test from 'node:test';
import assert from 'node:assert/strict';
import { proposerFacade, suggestion, comparerFacades, corriger } from '../src/geo/facade.ts';
import { choisirPhoto } from '../src/geo/scenePhoto.ts';

const f=(x,y=.7,porte=0)=>({x,y,w:.1,h:.2,porte});
const boxes=[f(.2),f(.8,.71),f(.5,.31),f(.5,.75,1)];

test('Rangées ordonnées du bas vers le haut et comparaison provisoire sans confirmation implicite',()=>{
  const a=proposerFacade(boxes), b=proposerFacade([...boxes].reverse().map(v=>({...v,x:.1+.8*v.x})));
  assert.deepEqual(a.reperes.map(r=>r.rang),[0,0,1,'porte']);
  assert.match(suggestion(a,b),/Estimation.*similaire/);
  assert.doesNotMatch(suggestion(a,b),/porte/);
  assert.match(suggestion({...a,complete:true},{...b,complete:true}),/et la porte/);
  assert.match(comparerFacades(a,b),/attente/);
  assert.equal(a.complete,false);
  assert.equal(suggestion(a,{...b,auto:false}),null);
});
test('Façades partielles, plusieurs portes ou étages ambigus restent à vérifier',()=>{
  const a=proposerFacade(boxes);
  for (const extra of [[f(.05)],[f(.9,.7,1)],[f(.35,.58)],[f(.1,.45),f(.3,.15)]])
    assert.equal(suggestion(a,proposerFacade([...boxes,...extra])),null);
  assert.equal(suggestion(a,proposerFacade(boxes.slice(0,2))),null);
  assert.match(suggestion(a,proposerFacade([...boxes,f(.65,.3)])),/masquées/);
});
test('Absence de moteur ou géométrie invalide',()=>{
  for (const data of [null,undefined,[],[f(NaN)],[f(.99)],[{...f(.1),w:0}]])
    assert.equal(proposerFacade(data),undefined);
});
test('Correction sur le rectangle, suppression et conservation lors de la resélection',()=>{
  const a=proposerFacade(boxes);
  const pts=corriger(a.reperes,{x:.24,y:.71,rang:1});
  assert.equal(pts.length,4);
  assert.equal(pts.at(-1).rang,1);
  assert.equal(pts.at(-1).x,.2);
  const facade={reperes:corriger(pts,{x:.2,y:.7,rang:1}),complete:false};
  assert.equal(facade.reperes.length,3);
  const photo={jpeg:'a',labels:[],facade};
  assert.equal(choisirPhoto({photos:[photo],position:0},{...photo,facade:a}).photos[0],photo);
});

test('Au-delà de trois rangées, rectangles visibles sans inventer des niveaux',()=>{
  const data=[.2,.4,.6,.8].map(y=>f(.5,y));
  const a=proposerFacade(data);
  assert.deepEqual(a.reperes,[]);
  assert.deepEqual(a.apercu,data);
  assert.equal(suggestion(a,a),null);
});
