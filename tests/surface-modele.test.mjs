import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { lireAnnonce, isolerTexteAnnonce } from '../src/geo/annonceIndices.ts';
import { choisirSurface, observations, suggererHabitable } from '../src/geo/indicesSurface.ts';

function proposer(s) {
  const t=isolerTexteAnnonce(s).texte;
  return suggererHabitable(t,lireAnnonce(t))?.valeur ?? null;
}
test('Une seule proposition locale pour une surface absente',()=>{
  assert.equal(observations('Maison, 120 m², 5 pièces')[0].features.length,39);
  assert.equal(proposer('Maison, 120 m², 5 pièces'),120);
  assert.equal(proposer('Maison individuelle de 104 m² sur terrain'),104);
});
test('Préserver les corrections, les contradictions et les parcelles',()=>{
  assert.equal(proposer('Maison 110 m²'),null);
  assert.equal(proposer('Maison 110 m². Surface habitable : 90 m²'),null);
  assert.equal(proposer('Terrain de 120 m²'),null);
  assert.equal(proposer('Appartement de 110 m²'),null);
  assert.equal(proposer('Maison\nAnnonces similaires\nMaison, 120 m², 5 pièces'),null);
});
test('Aucune proposition pour un garage ou une emprise au sol',()=>{
  for (const t of ['Maison familiale de 112 m² au sol','Maison 4 pièces avec garage de 26 m²','Maison à rénover avec terrasse de 45 m²','Maison avec une emprise au sol de 100 m²']) assert.equal(proposer(t),null,t);
});

test('Contrôle indépendant des scores sur 260 fiches sans texte ni adresse',()=>{
  const rows=readFileSync(new URL('../benchmarks/controle.jsonl',import.meta.url),'utf8').trim().split('\n').map(line=>JSON.parse(line));
  assert.equal(rows.length,260);
  for(const [mode,minCorrect,maxWrong] of [[0,22,3],[1,62,1]]){
    let correct=0, wrong=0;
    for(const row of rows){
      const [, , candidates]=row[mode];
      const result=choisirSurface(candidates.map(([value,mask])=>({
        value,extrait:'',features:Array.from({length:39},(_,i)=>Math.floor(parseInt(mask,16)/2**i)%2),
      })));
      if(result?.valeur===0) correct++;
      else if(result) wrong++;
    }
    assert.ok(correct>=minCorrect && wrong<=maxWrong,JSON.stringify({mode,correct,wrong}));
  }
});
