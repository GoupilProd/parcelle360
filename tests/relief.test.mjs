import test from 'node:test';
import assert from 'node:assert/strict';
import { planRelief, parseElevations, analyseRelief } from '../src/geo/relief.ts';

const rectangle = (x, y, w, h) => [[x,y],[x+w,y],[x+w,y+h],[x,y+h],[x,y]];
const polygon = (...rings) => ({ type: 'Polygon', coordinates: rings });
const terrain = polygon(rectangle(-2, 48, 0.002, 0.001));

test('dimensions métriques, coupe et échantillons sont cohérents', () => {
  const p = planRelief(terrain);
  assert.ok(p);
  assert.ok(p.eastWestM > 140 && p.eastWestM < 160);
  assert.ok(p.northSouthM > 100 && p.northSouthM < 120);
  assert.ok(p.perimeterM > 500 && p.perimeterM < 540);
  assert.ok(p.profile.lengthM > 100);
  assert.ok(p.points.every(([x,y]) => x > -2 && x < -1.998 && y > 48 && y < 48.001));
  assert.ok(p.points.length < 750);
});

test('la coupe et tous les échantillons évitent un trou cadastral', () => {
  const outer = rectangle(0, 0, 0.002, 0.002);
  const hole = rectangle(0.0007, 0.0007, 0.0006, 0.0006);
  const p = planRelief(polygon(outer, hole));
  const insideHole = ([x,y]) => x >= 0.0007 && x <= 0.0013 && y >= 0.0007 && y <= 0.0013;
  assert.ok(p);
  assert.ok(p.points.every(pt => !insideHole(pt)));
  const a = p.points[p.profile.indices[0]];
  const b = p.points[p.profile.indices.at(-1)];
  for (let i = 0; i <= 100; i++) {
    const t = i / 100;
    assert.equal(insideHole([a[0]*(1-t)+b[0]*t, a[1]*(1-t)+b[1]*t]), false);
  }
});

test('un multipolygone disjoint ne génère pas une coupe traversant le voisin', () => {
  const p = planRelief({ type: 'MultiPolygon', coordinates: [[rectangle(0,0,0.001,0.001)], [rectangle(0.003,0,0.001,0.001)]] });
  assert.equal(p.sampledComponents, 2);
  assert.ok(p.points.every(([x]) => x < 0.001 || x > 0.003));
  const xs = p.profile.indices.map(i => p.points[i][0]);
  assert.ok(xs.every(x => x < 0.001) || xs.every(x => x > 0.003));
});

test('le service IGN distingue les altitudes non couvertes de zéro et des valeurs négatives', () => {
  assert.deepEqual(parseElevations({ elevations: [-99999,0,-12,45.2,null,Infinity,-33509.54] }, 7), [null,0,-12,45.2,null,null,null]);
  assert.throws(() => parseElevations({ elevations: [0] }, 2));
});

test('un terrain plat mesuré reste distinct d’une absence de données', () => {
  const p = planRelief(terrain);
  const flat = analyseRelief(p, p.points.map(() => 32));
  assert.equal(flat.denivele, 0);
  assert.equal(flat.penteMoyennePct, 0);
  const missing = analyseRelief(p, p.points.map(() => null));
  assert.equal(missing.denivele, null);
  assert.equal(missing.penteMoyennePct, null);
  assert.equal(missing.partial, true);
});

test('une coupe partielle ne donne pas une pente artificielle', () => {
  const p = planRelief(terrain);
  const values = p.points.map((_, i) => i);
  values[p.profile.indices[1]] = null;
  const r = analyseRelief(p, values);
  assert.equal(r.partial, true);
  assert.equal(r.penteMoyennePct, null);
  assert.ok(r.denivele > 0);
});

test('la pente d’une coupe vaut la variation verticale absolue divisée par sa longueur', () => {
  const p = planRelief(terrain);
  const values = p.points.map(() => 100);
  p.profile.indices.forEach((idx,i) => { values[idx] = 100 + (0.1 * p.profile.lengthM * i / (p.profile.indices.length - 1)); });
  const result = analyseRelief(p, values);
  assert.ok(Math.abs(result.penteMoyennePct - 10) < 1e-8);
});
test('les géométries invalides ne produisent pas de relief fictif', () => {
  assert.equal(planRelief(polygon([])), null);
  assert.equal(planRelief(polygon(rectangle(0, 0, 0, 0))), null);
  assert.equal(planRelief(polygon(rectangle(0, 0, 5, 5))), null);
});
