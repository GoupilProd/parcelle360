import test from 'node:test';
import assert from 'node:assert/strict';
import { verticalDrag, scrollTarget } from '../src/geo/scrollGesture.ts';

test('un toucher ou un petit déplacement reste un appui sur un onglet', () => {
  for (const [x,y] of [[0,0],[1,8],[23,14],[11,11]]) assert.equal(verticalDrag(x,y,1),false);
  assert.equal(verticalDrag(1,-60,2),false);
});
test('un balayage vertical fait défiler dans le bon sens', () => {
  assert.ok(verticalDrag(1,-30,1));
  assert.ok(verticalDrag(1,30,1));
  assert.equal(scrollTarget(100,-30,600),130);
  assert.equal(scrollTarget(100,30,600),70);
});
test('inertie bornée et limites du contenu', () => {
  assert.equal(scrollTarget(0,20,600),0);
  assert.equal(scrollTarget(590,-50,600),600);
  assert.equal(scrollTarget(20,-15,-100),0);
  assert.equal(scrollTarget(50,-10,900,-8),380);
  assert.equal(scrollTarget(50,-10,900,NaN),60);
});
