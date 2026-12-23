import test from 'node:test';
import assert from 'node:assert/strict';
import { reperesNumerotes, zoomPour } from '../src/geo/reperes.ts';
import { ARRETS, arretVoisin } from '../src/geo/panneau.ts';

const points = [
  { rang: 1, at: [-1.90, 47.58] },
  { rang: 2, at: [-1.830, 47.630] },
  { rang: 3, at: [-1.8302, 47.6301] },
  { rang: 4, at: [-1.76, 47.63] },
];

test('les pistes serrées ne gardent que le numéro de la mieux classée', () => {
  assert.deepEqual([...reperesNumerotes(points, 1, 11)].sort(), [1, 2, 4]);
});

test('la piste choisie garde toujours son numéro', () => {
  const n = reperesNumerotes(points, 3, 11);
  assert.ok(n.has(3));
  assert.ok(!n.has(2));
});

test('en zoomant, chaque piste retrouve son numéro', () => {
  assert.equal(reperesNumerotes(points, 1, 18).size, 4);
});

test('le zoom estimé fait tenir la zone dans le cadre', () => {
  const z = zoomPour([-1.95, 47.55, -1.75, 47.68], 300, 250);
  assert.ok(z > 8 && z < 12, String(z));
  assert.equal(zoomPour([-1.8, 47.6, -1.8, 47.6], 300, 250), 19);
});

test('le panneau se pose sur l’arrêt le plus proche, ou suit le geste', () => {
  assert.equal(arretVoisin(0.55), 'milieu');
  assert.equal(arretVoisin(0.9), 'haut');
  assert.equal(arretVoisin(0.62, 1), 'haut');
  assert.equal(arretVoisin(0.58, -1), 'bas');
  assert.equal(arretVoisin(ARRETS.haut, -1), 'milieu');
});
