import test from 'node:test';
import assert from 'node:assert/strict';
import { simulatePlacement, distanceToRoad, daylightAtSolstices, rentalScenario } from '../src/geo/projet.ts';
import { contourGrid, makeContours } from '../src/geo/contours.ts';

const rect=(x,y,w,h)=>[[x,y],[x+w,y],[x+w,y+h],[x,y+h],[x,y]];
const poly=(...rings)=>({type:'Polygon',coordinates:rings});
const parcel=poly(rect(0,0,.001,.001));
test('implantation intérieure, débord et bâtiment en conflit',()=>{
  let p=simulatePlacement(parcel,[.0005,.0005],0,0,10,8,45,[]);
  assert.equal(p.inside,true);assert.equal(p.buildingConflict,false);assert.equal(p.areaM2,80);
  p=simulatePlacement(parcel,[.0005,.0005],100,0,10,8,0,[]);
  assert.equal(p.inside,false);
  p=simulatePlacement(parcel,[.0005,.0005],0,0,10,8,0,[poly(rect(.00048,.00048,.00004,.00004))]);
  assert.equal(p.buildingConflict,true);
  assert.equal(simulatePlacement(parcel,[.0005,.0005],0,0,10,8,0,null).buildingConflict,null);
});
test('les trous et concavités sont exclus même si les coins sont à l’intérieur',()=>{
  const withHole=poly(rect(0,0,.001,.001),rect(.00048,.00048,.00004,.00004));
  assert.equal(simulatePlacement(withHole,[.0005,.0005],0,0,30,30,0,[]).inside,false);
});
test('distance routière à l’axe et non au centre cadastral',()=>{
  const road={type:'LineString',coordinates:[[.0011,-.0001],[.0011,.0011]]};
  assert.ok(Math.abs(distanceToRoad(parcel,road)-11.13)<.1);
  assert.equal(distanceToRoad(parcel,{type:'LineString',coordinates:[[-.001,.0005],[.002,.0005]]}),0);
});
test('durée du jour tient compte de l’hémisphère',()=>{
  const france=daylightAtSolstices(48),reunion=daylightAtSolstices(-21),equator=daylightAtSolstices(0);
  assert.ok(france.juneHours>15&&france.decemberHours<9);
  assert.ok(reunion.decemberHours>reunion.juneHours);
  assert.ok(Math.abs(equator.juneHours-equator.decemberHours)<.01);
  assert.equal(daylightAtSolstices(NaN),null);
});
test('budget locatif : vacance, coût et charges',()=>{
  const s=rentalScenario({purchase:200000,fees:15000,works:5000,rent:900,expenses:100,vacant:1});
  assert.equal(s.total,220000);assert.equal(s.collected,9900);assert.equal(s.remaining,8700);
  assert.ok(Math.abs(s.grossPct-4.5)<.001);
  assert.equal(rentalScenario({purchase:0,fees:0,works:0,rent:900,expenses:100,vacant:1}),null);
  assert.equal(rentalScenario({purchase:1,fees:0,works:0,rent:0,expenses:0,vacant:13}),null);
});
test('courbes interpolées, terrain plat et données manquantes',()=>{
  const grid=contourGrid([0,0,1,1],2,2);
  const c=makeContours(grid,[0,20,0,20]);
  assert.ok(c.lines.features.length>0);
  assert.ok(c.lines.features.every(f=>f.geometry.coordinates.every(([x])=>x>=0&&x<=1)));
  assert.equal(makeContours(grid,[20,20,20,20]).lines.features.length,0);
  const missing=makeContours(grid,[null,20,0,null]);
  assert.equal(missing.lines.features.length,0);assert.equal(missing.partial,true);
});
