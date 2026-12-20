import test from 'node:test';
import assert from 'node:assert/strict';
import { ajouterRepere, comparerFacades } from '../src/geo/facade.ts';
import { planBati, reconnaitrePlan, vuePlan, couvertureIgn } from '../src/geo/planBati.ts';
import { analyserToit, comparerToit, groupesToit } from '../src/geo/toiture.ts';
import { indiceScene } from '../src/geo/scenePhoto.ts';
import { readFileSync } from 'node:fs';

const rectangle=[[0,0],[12,0],[12,8],[0,8]];
const l=[[0,0],[12,0],[12,5],[6,5],[6,9],[0,9]];
const u=[[0,0],[4,0],[4,6],[9,6],[9,0],[13,0],[13,10],[0,10]];
const t=[[0,0],[12,0],[12,4],[8,4],[8,10],[4,10],[4,4],[0,4]];
const z=[[0,0],[8,0],[8,3],[12,3],[12,7],[4,7],[4,4],[0,4]];

test('Les plans sont invariants par rotation, sens et choix du premier sommet',()=>{
  for (const [plan,forme] of [[rectangle,'rectangle'],[l,'L'],[u,'U'],[t,null],[z,null]]) {
    for(let i=0;i<plan.length;i++){
      const c=Math.cos(i),s=Math.sin(i);
      const points=plan.map(([x,y])=>[x*c-y*s+100,x*s+y*c-22]);
      const shifted=points.slice(i).concat(points.slice(0,i));
      assert.equal(reconnaitrePlan(shifted),forme);
      assert.equal(reconnaitrePlan(shifted.reverse()),forme);
    }
  }
});
test('Petits décalages tolérés et contours ambigus non classés',()=>{
  assert.equal(reconnaitrePlan([[0,0],[6,.1],...rectangle.slice(1)]),'rectangle');
  assert.equal(reconnaitrePlan([[0,0],[12,0],[6,8],[0,8]]),null);
  assert.equal(reconnaitrePlan([[0,0],[10,10],[0,10],[10,0]]),null);
  assert.equal(reconnaitrePlan([[0,0],[10,0],[10,6],[9,6],[9,9],[0,9]]),null);
  assert.equal(reconnaitrePlan([[0,0],[25,0],[25,10],[23,10],[23,18],[0,18]]),null);
  assert.equal(reconnaitrePlan([[0,0],[6,0],[6,2],[13,2],[13,0],[19,0],[19,16],[0,16]]),null);
});
const poly=pts=>({type:'Polygon',coordinates:[[...pts,pts[0]].map(([x,y])=>[2+x/111320,-y/111320])]});
const maison={geometry:poly(l),surface:84,usage:'Résidentiel',toit:'23'};
const annexe={geometry:poly([[12,0],[16,0],[16,4],[12,4]]),surface:16,usage:'Annexe'};
test('Une annexe proche est signalée sans supposer un garage ni une extension',()=>{
  assert.equal(planBati([maison,annexe]).annexeProche,true);
  assert.equal(planBati([maison,{...annexe,usage:'Indifférencié'}]).annexeProche,false);
  assert.equal(planBati([maison,{...annexe,geometry:poly([[13,0],[16,0],[16,4],[13,4]])}]).annexeProche,false);
  assert.equal(planBati([maison,maison]),null);
  assert.equal(planBati([annexe]),null);
  assert.equal(planBati([{...maison,geometry:{type:'Polygon',coordinates:[...poly(l).coordinates,...poly(u).coordinates]}}]),null);
});
test('Vue IGN orientée nord, cadrage carré, emprise et image dans la même projection',()=>{
  const v=vuePlan([[2,48],[2.0001,48],[2.0001,48.0001],[2,48.0001]]);
  const url=new URL(v.uri);
  assert.equal(url.host,'data.geopf.fr');
  const [w,s,e,n]=url.searchParams.get('BBOX').split(',').map(Number);
  assert.ok(Math.abs((e-w)-(n-s))<.002);
  const pts=v.points.split(' ').map(p=>p.split(',').map(Number));
  assert.ok(pts[2][1]<pts[0][1] && pts[1][0]>pts[0][0]);
  assert.ok(pts.flat().every(x=>x>0 && x<512));
  assert.equal(vuePlan([[1,2],[1,2],[1,2]]),null);
});
test('Les matériaux mixtes et inconnus gardent leur sens',()=>{
  assert.deepEqual(couvertureIgn('23'),['ardoises','zinc ou aluminium']);
  assert.deepEqual(couvertureIgn('02'),['ardoises']);
  assert.deepEqual(couvertureIgn('11'),['tuiles']);
  for (const code of ['00','',null,'TL',12,'3x']) assert.deepEqual(couvertureIgn(code),[]);
  assert.match(comparerToit('métal',couvertureIgn('23')),/compatible/);
  assert.match(comparerToit('ardoises',[]),/ne permet pas/);
  assert.match(comparerToit('tuiles',['béton']),/vérifier/);
});
test('Toit et scène sont distincts, pas de signal forcé en cas de doute',()=>{
  const cues=JSON.parse(readFileSync('modules/lecture/android/src/main/assets/indices-clip.json','utf8'));
  const base=Object.fromEntries(Object.keys(cues).map(k=>[k,.19]));
  assert.ok(groupesToit.every(k=>k in base));
  const s={...base,maison:.29,toit_tuile:.33,pan_quatre:.32};
  assert.equal(indiceScene(s),'maison');
  assert.deepEqual(analyserToit(s),{materiau:'tuiles',silhouette:'quatre pans'});
  assert.equal(analyserToit({...s,toit_ardoise:.325}).materiau,null);
  assert.equal(analyserToit({...s,toit_autre:.39}).materiau,null);
  assert.equal(analyserToit({...s,pan_quatre:NaN}).materiau,null);
  assert.equal(analyserToit({...s,piscine:.36}).silhouette,null);
});
const facade=(xs,rang=0)=>({complete:true,reperes:xs.map(x=>({x,y:.7,rang}))});
test('Un recadrage horizontal et un ordre de saisie différent ne changent pas les alignements',()=>{
  const a=facade([.1,.4,.9]), b=facade([.65,.4,.25]);
  a.reperes.push({rang:1,x:.4,y:.2});
  b.reperes.push({rang:1,x:.4,y:.3});
  assert.match(comparerFacades(a,b),/similaire/);
  b.reperes[3].x=.6;
  assert.match(comparerFacades(a,b),/diffèrent/);
  b.reperes[3].rang=2;
  assert.match(comparerFacades(a,b),/premier étage/);
});
test('Façade partielle, repères trop proches ou trop peu nombreux',()=>{
  const a=facade([.1,.9]);
  assert.match(comparerFacades(a,a),/trois repères/);
  assert.match(comparerFacades(a,{...a,complete:false}),/attente/);
  const b=facade([.5,.51,.55]);
  assert.match(comparerFacades(b,b),/trois repères/);
  assert.equal(ajouterRepere(a.reperes,{x:.1,y:.7,rang:0}).length,2);
  assert.equal(ajouterRepere(a.reperes,{x:1.2,y:.8,rang:1}).length,2);
});
test('Porte principale unique et prise en compte seulement si visible des deux côtés',()=>{
  const a=facade([.1,.9]),b=facade([.1,.9]);
  a.reperes=ajouterRepere(a.reperes,{x:.5,y:.8,rang:'porte'});
  assert.match(comparerFacades(a,b),/trois repères/);
  b.reperes=ajouterRepere(b.reperes,{x:.7,y:.8,rang:'porte'});
  assert.match(comparerFacades(a,b),/diffèrent/);
  b.reperes=ajouterRepere(b.reperes,{x:.5,y:.8,rang:'porte'});
  assert.equal(b.reperes.length,3);
  assert.match(comparerFacades(a,b),/et la porte/);
});
