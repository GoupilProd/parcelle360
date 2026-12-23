import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// L'appli importe sans extension : on la complète pour Node.
const hook = registerHooks({ resolve: (id, ctx, next) => next(/^\.\.?\//.test(id) && !/\.\w+$/.test(id) ? id + '.ts' : id, ctx) });
const { cotesParcelle } = await import('../src/geo/cotes.ts');
hook.deregister();

const m = 1 / 111320, lat = 48.1, kx = m / Math.cos((lat * Math.PI) / 180);
const poly = (pts) => ({ type: 'Polygon', coordinates: [[...pts, pts[0]].map(([x, y]) => [-1.8 + x * kx, lat + y * m])] });
const longueurs = (g) => cotesParcelle(g).map((c) => Math.round(c.longueurM)).sort((a, b) => a - b);

test('une limite droite découpée en segments donne une seule cote', () => {
  assert.deepEqual(longueurs(poly([[0, 0], [7, 0.05], [16, 0], [16, 12], [16.1, 30], [0, 30]])), [16, 16, 30, 30]);
});

test('le sens de saisie ne change pas les cotes et un vrai décrochement reste', () => {
  const l = [[0, 0], [11, 0], [11, 15], [21, 15], [21, 30], [0, 30]];
  assert.deepEqual(longueurs(poly(l)), [10, 11, 15, 15, 21, 30]);
  assert.deepEqual(longueurs(poly([...l].reverse())), [10, 11, 15, 15, 21, 30]);
});

test('une géométrie vide ne produit aucune cote', () => {
  assert.deepEqual(cotesParcelle({ type: 'Polygon', coordinates: [] }), []);
});
