import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { auditerCorpus, groupe } from '../benchmarks/audit-corpus.mjs';

const manifest = { agence: { autorisee: true, nature: 'annonces', justification: 'Exemples synthétiques de test' },
  partenaire: { autorisee: true, nature: 'annonces', justification: 'Exemples synthétiques de test' },
  dvf: { autorisee: true, nature: 'transactions', justification: 'Données publiques' } };
// Ces fixtures sont synthétiques, et ne sont jamais comptées comme annonces réelles.
const cp = name => Array.from({length: 100}, (_, i) => String(35000 + i)).find(v => groupe(v) === name);
const row = (more = {}) => ({ source: 'agence', id: 'TEST', dateObservation: '2026-12-20',
  codePostal: cp('test'), type: 'maison', h: 120, g: 700,
  title: 'Maison familiale de quatre pièces', desc: 'Maison, surface habitable 120 m². Terrain de 700 m².',
  referenceRetiree: true, ...more });

test('Groupes déterministes et disjoints par code postal, même convention V1', () => {
  for (const name of ['train', 'validation', 'test']) {
    assert.equal(groupe(cp(name)), name);
  }
  assert.throws(() => groupe('35'));
});
test('Refuse les sources non autorisées et distingue les transactions', () => {
  const a = auditerCorpus([row({source:'inconnue'}), row({source:'dvf'})], manifest);
  assert.equal(a.retenues, 0);
  assert.deepEqual(a.exclusions, {autorisation_non_documentee: 2});
});
test('Rejette références ambiguës, dates invalides et référence non retirée', () => {
  const a = auditerCorpus([row({h:700}), row({dateObservation:'2026-02-30'}), row({referenceRetiree:false})], manifest);
  assert.equal(a.retenues, 0);
  assert.deepEqual(a.exclusions, {references_ambigues:1, schema:1, reference_non_retiree:1});
});
test('Déduplique identifiant, texte et jeton de bien entre sources', () => {
  const a = auditerCorpus([row(), row({id:'B', bien:'B1'}),
    row({source:'partenaire', id:'C', bien:'B1', desc:'Une habitation de 120 m², avec un terrain de 700 m².'})], manifest);
  assert.equal(a.retenues, 1);
  assert.equal(a.exclusions.doublon, 2);
});
test('Exclut toute composante si labels ou code postal divergent', () => {
  const a = auditerCorpus([row(), row({h:99}), row({source:'partenaire', id:'B', codePostal:cp('train')})], manifest);
  assert.equal(a.retenues, 0);
  assert.equal(a.exclusions.doublon_contradictoire, 3);
});
test('Sépare evaluation test et mentions entraînement ; résumé non inventé', () => {
  const a = auditerCorpus([
    row(), row({id:'TRAIN', codePostal:cp('train'), desc:'Maison indépendante: habitable 85 m², terrain de 500 m².', h:85, g:500}),
    row({id:'VALID', codePostal:cp('validation'), desc:'Pavillon distinct: surface habitable 93 m² et terrain de 300 m².', h:93, g:300}),
  ], manifest);
  assert.deepEqual(a.groupes, {train:1, validation:1, test:1});
  assert.equal(a.evaluationTest.description.n, 1);
  assert.equal(a.evaluationTest.resume.n, 0);
  assert.ok(a.masquesEntrainement.length);
  assert.ok(a.masquesEntrainement.every(m=>m.total >= m.habitable && m.total >= m.terrain));
});
test('Dédoublonnage stable et absence de texte ou identifiant dans les sorties', () => {
  const records = [row(), row({source:'partenaire', id:'SECRET_ID', all:'Maison surface habitable 120 m²; terrain 700 m².'})];
  assert.deepEqual(auditerCorpus(records, manifest), auditerCorpus(records.slice().reverse(), manifest));
  const result = JSON.stringify(auditerCorpus(records, manifest));
  assert.ok(!result.includes('SECRET_ID'));
  assert.ok(!result.includes(records[0].desc));
});
test('Les noms de sources ne peuvent pas modifier le prototype des compteurs', () => {
  const sources = JSON.parse('{"__proto__":{"autorisee":true,"nature":"annonces","justification":"fixture synthétique"}}');
  const a = auditerCorpus([row({source:'__proto__'})], sources);
  assert.equal(a.sources.__proto__.test, 1);
  assert.equal(Object.prototype.test, undefined);
});

test('CLI ne publie pas les masques et refuse d’écraser un export', () => {
  const temp = mkdtempSync(join(tmpdir(), 'parcelle-corpus-'));
  try {
    const lot = join(temp, 'lot.jsonl');
    const sources = join(temp, 'sources.json');
    const masks = join(temp, 'train.csv');
    writeFileSync(lot, JSON.stringify(row({codePostal:cp('train')})));
    writeFileSync(sources, JSON.stringify(manifest));
    const args = ['--experimental-strip-types', 'benchmarks/audit-corpus.mjs', lot, sources, '--masques', masks];
    const output = JSON.parse(execFileSync(process.execPath, args, {encoding:'utf8'}));
    assert.equal(output.retenues, 1);
    assert.ok(!Object.hasOwn(output, 'masquesEntrainement'));
    assert.ok(output.mentionsEntrainement > 0);
    const original = readFileSync(masks, 'utf8');
    assert.match(original, /^flags,total,habitable,terrain/);
    assert.throws(() => execFileSync(process.execPath, args, {stdio:'pipe'}));
    assert.equal(readFileSync(masks, 'utf8'), original);
  } finally { rmSync(temp, {recursive:true,force:true}); }
});
