import test from 'node:test';
import assert from 'node:assert/strict';
import worker, { deduplicate, matchesFilters, paginate, summarize } from '../server/src/worker.js';
import { defaultCes, computePotentiel } from '../src/geo/potentiel.ts';

test('aucune hypothèse automatique sans zonage suffisamment couvert', () => {
  const z = { status: 'zone', type: 'U', coverage: 1, gpuUrl: '' };
  assert.equal(defaultCes(null), null);
  assert.equal(defaultCes({ ...z, coverage: 0.6 }), null);
  assert.equal(defaultCes({ ...z, multi: true }), null);
  assert.equal(defaultCes({ ...z, type: 'N' }), null);
  assert.equal(defaultCes(z), 0.5);
  assert.equal(computePotentiel(500, 100, null, null).empriseRestanteM2, null);
  assert.equal(computePotentiel(500, 100, 0.4, null).empriseRestanteM2, 100);
  assert.equal(computePotentiel(500, 600, 0.4, null).empriseRestanteM2, 0);
  assert.equal(computePotentiel(0, 0, 0.4, null).level, 'Indéterminé');
});

const vente = (id, rest = {}) => ({ id, date: '2025-01-01', type: 'maison', surface: 100, valeur: 200000, prixM2: 2000, terrain: 400, pieces: 4, distance: 50, lots: 1, parcelles: ['A'], ...rest });
test('une mutation inter-section est unique et son prix incohérent est écarté', () => {
  const r = deduplicate([vente('1'), vente('1', { parcelles: ['B'], surface: 50, prixM2: 4000, distance: 10 })]);
  assert.equal(r.length, 1);
  assert.equal(r[0].prixM2, null);
  assert.deepEqual(r[0].parcelles, ['A', 'B']);
  assert.equal(r[0].distance, 10);
});
test('les filtres sont appliqués à toutes les ventes avant pagination', () => {
  const all = [...Array.from({ length: 170 }, (_, i) => vente(String(i), { surface: 40 })), ...Array.from({ length: 155 }, (_, i) => vente('ok' + i))];
  const params = new URLSearchParams('type=maison&surfaceMin=80&prixMax=250000');
  const matched = all.filter(v => matchesFilters(v, params));
  const first = paginate(matched, params);
  assert.equal(first.info.total, 155);
  assert.equal(first.ventes.length, 150);
  params.set('offset', String(first.info.nextOffset));
  const last = paginate(matched, params);
  assert.equal(last.ventes.length, 5);
  assert.equal(last.info.nextOffset, null);
  assert.equal(matchesFilters(vente('x', { surface: null }), params), false);
});
test('une mutation sans identifiant est exclue ; les échanges ne servent pas à estimer', () => {
  const row = { id_mutation: 'x', nature_mutation: 'Echange', type_local: 'Maison', surface_reelle_bati: 100, valeur_fonciere: 100000, date_mutation: '2025-01-01' };
  const out = summarize([{...row, id_mutation: null}, row]);
  assert.equal(out.length, 1);
  assert.equal(out[0].prixM2, null);
});
test('coordonnées absentes : erreur explicite plutôt qu’un point 0,0', async () => {
  const r = await worker.fetch(new Request('https://test.invalid/v1/ventes'), {}, {});
  assert.equal(r.status, 400);
});
test('une section indisponible est signalée comme couverture partielle', async () => {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async (url) => {
      if (String(url).includes('apicarto')) return Response.json({ features: ['AA','AB'].map(section => ({ properties: { code_insee: '35238', section } })) });
      if (String(url).endsWith('AB')) return new Response('', { status: 503 });
      return Response.json({ mutations: [] });
    };
    const r = await worker.fetch(new Request('https://test.invalid/v1/ventes?lon=-1&lat=48'), {}, {});
    const payload = await r.json();
    assert.equal(r.status, 200);
    assert.deepEqual(payload.couverture, { sectionsTrouvees: 2, sectionsConsultees: 1, sectionsEchec: 1, complete: false });
  } finally { globalThis.fetch = original; }
});
