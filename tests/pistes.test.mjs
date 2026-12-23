import test from 'node:test';
import assert from 'node:assert/strict';
import { departage, lignesComparaison, repartition, resumeCriteres } from '../src/geo/pistes.ts';

const k = (nom, etat) => ({ nom, etat, detail: '' });
const annonce = { type: 'maison', terrain: 480, habitable: 128, dpe: 'D', ges: null, kwh: 219, co2: null, dateDpe: null };

test('les données absentes restent inconnues et ne comptent pas comme un écart', () => {
  const criteres = [k('Surface du terrain', 'proche'), k('Surface habitable', 'inconnu'), k('Classe énergie', 'a_verifier')];
  assert.deepEqual(repartition(criteres), { ok: 1, differents: 1, inconnus: 1 });
  assert.equal(resumeCriteres(criteres), '1 compatible, 1 différent, 1 inconnu');
  assert.equal(resumeCriteres([k('x', 'inconnu')]), 'Données insuffisantes');
  const lignes = lignesComparaison(annonce, { terrain: 473, bati: null, logement: null, criteres });
  assert.deepEqual(lignes.map((l) => l.nom), ['Terrain', 'Habitable', 'Lettre énergie', 'Énergie']);
  assert.equal(lignes[1].valeur, null);
  assert.equal(lignes[3].etat, 'inconnu');
});

test('le départage suit le score et cite les écarts propres à la moins bonne piste', () => {
  const un = { rang: 1, score: 80, criteres: [k('Surface habitable', 'proche')] };
  const deux = { rang: 2, score: 40, criteres: [k('Surface habitable', 'a_verifier')] };
  assert.match(departage(deux, un).titre, /piste 1/);
  assert.match(departage(un, deux).detail, /surface habitable/);
  assert.match(departage(un, { ...deux, score: 80 }).titre, /Rien/);
});
