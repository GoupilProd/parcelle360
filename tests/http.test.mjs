import test from 'node:test';
import assert from 'node:assert/strict';
import { getJson, ApiError } from '../src/api/http.ts';

function pending(t) {
  return t.mock.method(globalThis, 'fetch', (_, {signal}) => new Promise((resolve, reject) => {
    signal.addEventListener('abort', () => reject(new Error('abort')), {once:true});
  }));
}

test('Plan fermé avant chargement : aucun appel réseau', async t => {
  const fetch = pending(t);
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(getJson('plan', 100, controller.signal), /annulée/);
  assert.equal(fetch.mock.callCount(), 0);
});

test('Changement de zone : la requête en cours est interrompue', async t => {
  const fetch = pending(t);
  const controller = new AbortController();
  const result = getJson('zone', 1000, controller.signal);
  controller.abort();
  await assert.rejects(result, /annulée/);
  assert.ok(fetch.mock.calls[0].arguments[1].signal.aborted);
});

test('Le délai reste distinct de l’annulation', async t => {
  pending(t);
  await assert.rejects(getJson('plan', 5), /Délai dépassé/);
});

test('Une annulation tardive ne touche pas une réponse terminée', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => ({ok:true, json:async () => [42]}));
  const controller = new AbortController();
  assert.deepEqual(await getJson('zone', 100, controller.signal), [42]);
  controller.abort();
  assert.equal(fetch.mock.calls[0].arguments[1].signal.aborted, false);
});

test('Les erreurs HTTP restent identifiables', async t => {
  t.mock.method(globalThis, 'fetch', async () => ({ok:false, status:503}));
  await assert.rejects(getJson('zone'), e => e instanceof ApiError && e.status === 503);
});
