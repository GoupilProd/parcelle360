import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../server/src/worker.js';

const call = (path, env = {}) => worker.fetch(new Request('https://test.invalid/v1/' + path), env, {});
const ventes = (suffix = '') => call('ventes?lon=-1&lat=48&rayon=300' + suffix);
function mockSections(t, count, rows) {
  t.mock.method(globalThis, 'fetch', async url => String(url).includes('apicarto')
    ? Response.json({ features: Array.from({length:count}, (_,i) => ({properties:{code_insee:'35238',section:String(i+1)}})) })
    : Response.json({mutations:rows}));
}
test('DVF : filtrage, dédoublonnage inter-sections, pagination et statistiques globales', async t => {
  mockSections(t, 2, Array.from({length:165}, (_,i)=>({
    id_mutation:String(i), nature_mutation:'Vente', type_local:'Maison', date_mutation:'2025-01-01',
    longitude:-1, latitude:48, surface_reelle_bati:i<10?40:100, valeur_fonciere:200000,
  })));
  const response = await ventes('&type=maison&surfaceMin=80');
  assert.match(response.headers.get('X-Robots-Tag'), /noindex/);
  const a=await response.json();
  assert.equal(a.couverture.complete,true);
  assert.equal(a.nombre,155);
  assert.equal(a.stats.maison.nombre,155);
  assert.equal(a.page.nextOffset,150);
  const b=await (await ventes('&type=maison&surfaceMin=80&offset=150')).json();
  assert.equal(b.ventes.length,5);
  assert.equal(b.page.nextOffset,null);
  assert.equal(new Set([...a.ventes,...b.ventes].map(v=>v.id)).size,155);
});
test('DVF : plafond de sections signalé sans conserver une réponse partielle', async t=>{
  mockSections(t,13,[]);
  const r=await ventes();
  assert.equal(r.headers.get('Cache-Control'),'no-store');
  assert.deepEqual((await r.json()).couverture,{sectionsTrouvees:13,sectionsConsultees:12,sectionsEchec:0,complete:false});
});
test('DVF : cadastre invalide et panne totale distincts de zéro vente', async t=>{
  t.mock.method(globalThis,'fetch',async()=>Response.json({}));
  assert.equal((await ventes()).status,502);
  t.mock.restoreAll();
  mockSections(t,2,null);
  assert.equal((await ventes()).status,502);
});
test('Production : Street View configuré, assistant distant isolé',async()=>{
  const env={GOOGLE_STREETVIEW_ENABLED:'true',GOOGLE_MAPS_EMBED_KEY:'x'.repeat(30)};
  assert.deepEqual(await (await call('street-view/config',env)).json(),{enabled:true});
  assert.equal((await call('assistant/annonce',env)).status,404);
});
