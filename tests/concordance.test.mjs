import test from 'node:test';
import assert from 'node:assert/strict';
import { concordance, nombreResultats, pageComplete } from '../src/geo/concordance.ts';
import { lireAnnonce } from '../src/geo/annonceIndices.ts';

const entree = {
  terrain: 500, terrainAnnonce: 500, tolerance: .05,
  type: 'maison', bati: 100, habitable: 140,
  contenanceOfficielle: true,
};

test('emprise au sol jamais assimilée à superficie habitable', () => {
  const c = concordance(entree);
  assert.equal(c.niveau, 'proche');
  assert.equal(c.criteres.find(c => c.nom === 'Surface habitable')?.etat, 'inconnu');
  assert.equal(concordance({...entree, habitable: 60}).score, c.score);
  assert.equal(concordance({...entree, habitable: 1000}).score, c.score);
});

test('bâti manquant non confondu avec aucun bâtiment recensé', () => {
  const inconnu = concordance({...entree, bati: null});
  const vide = concordance({...entree, bati: 0});
  assert.equal(inconnu.niveau, 'insuffisant');
  assert.equal(inconnu.criteres[1].etat, 'inconnu');
  assert.equal(vide.criteres[1].etat, 'a_verifier');
  assert.equal(inconnu.score, vide.score);
});

test('terrain bâti et non bâti, sans certitude de constructibilité', () => {
  const base = {...entree, type: 'terrain', habitable: null};
  assert.equal(concordance({...base, bati: 0}).criteres[1].etat, 'proche');
  assert.equal(concordance({...base, bati: 100}).criteres[1].etat, 'a_verifier');
  assert.equal(concordance({...base, bati: null}).niveau, 'insuffisant');
});

test('contenance absente : mesure géométrique identifiée comme approximative', () => {
  const c = concordance({...entree, contenanceOfficielle:false});
  assert.equal(c.criteres[0].etat,'inconnu');
  assert.equal(c.niveau,'insuffisant');
});

test('marge minimale de 3 m² et classement selon la surface seulement', () => {
  const a = {...entree, terrainAnnonce:20, terrain:22, tolerance:.02};
  assert.equal(concordance(a).criteres[0].etat,'proche');
  assert.ok(concordance({...a,terrain:21}).score > concordance(a).score);
  assert.equal(concordance({...a,bati:0}).score,concordance(a).score);
});

test('WFS: total inconnu, tronqué, numérique, invalide ou contradictoire', () => {
  for (const v of ['unknown', null, undefined, -1, '2.5', '', false]) assert.equal(nombreResultats(v),null);
  assert.equal(nombreResultats('250'),250);
  assert.equal(nombreResultats(0),0);
  assert.equal(pageComplete(250,150,150),false);
  assert.equal(pageComplete('unknown',150,150),false);
  assert.equal(pageComplete('unknown',0,150),true);
  assert.equal(pageComplete(100,100,150),true);
  assert.equal(pageComplete(0,1,150),false);
});

test('surface au sol, annexes et dépendances ne sont pas habitables', () => {
  assert.equal(lireAnnonce('Maison 120 m² au sol. Terrain 500 m².').habitable,null);
  assert.equal(lireAnnonce('Maison. Surface 120 m² de garage. Terrain 500 m².').habitable,null);
  assert.equal(lireAnnonce('Maison 110 m² habitables, 140 m² au sol.').habitable,110);
  assert.equal(lireAnnonce('Maison 3 pièces 85 m².').habitable,85);
});
