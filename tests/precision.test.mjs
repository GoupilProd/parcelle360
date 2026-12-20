import test from 'node:test';
import assert from 'node:assert/strict';
import { lireAnnonce } from '../src/geo/annonceIndices.ts';
import { diagnosticUnique, comparerDiagnostic, lireDiagnostic } from '../src/geo/diagnosticAnnonce.ts';
import { concordance, pointsTerrain } from '../src/geo/concordance.ts';
import { communs } from '../src/geo/indicesPhoto.ts';

test('Surfaces en tableau et titre arrondi',()=>{
  const a=lireAnnonce('Maison 100 m²\nSurface habitable (m²) : 99,6\nSurface du terrain (m²) : 1 200');
  assert.deepEqual([a.habitable,a.terrain],[99.6,1200]);
  assert.equal(lireAnnonce('Maison 100 m²\nSurface habitable (m²) 87').habitable,null);
  assert.equal(lireAnnonce('Maison\nSuperficie de la parcelle (m2) 1.370 m²').terrain,1370);
});
test('Les recommandations ne changent ni la surface ni le DPE',()=>{
  const a=lireAnnonce('Maison 120 m²\nDPE / GES : D / B\nCes biens qui pourraient vous plaire\nMaison 320 m²\nDPE G');
  assert.deepEqual([a.habitable,a.dpe,a.ges],[120,'D','B']);
});
test('Distinction des classes explicites et des échelles',()=>{
  const a=lireAnnonce('DPE : classe F\nB (GES)\nÉnergie primaire 311 kWh (EP)/m²/an\n8 kg éq CO₂/m²/an');
  assert.deepEqual([a.dpe,a.ges,a.kwh,a.co2],['F','B',311,8]);
  const b=lireAnnonce('DPE / GES : A / B / C / D');
  assert.deepEqual([b.dpe,b.ges],[null,null]);
  assert.equal(lireAnnonce('Entre 110 et 150 kWh/m²/an').kwh,null);
});
test('DPE en désaccord à vérifier manuellement',()=>{
  const a=lireAnnonce('DPE/GES : C/B\nClasse énergie E');
  assert.deepEqual([a.dpe,a.ges,a.conflitsDpe],[null,'B',['Classe énergie']]);
});
test('ADEME accepte chaînes numériques, dates horodatées et zéro réel',()=>{
  const d=lireDiagnostic({code_insee_ban:'35000',numero_voie_ban:'12',type_batiment:'Maison',numero_dpe:'a',_geopoint:'48,-1',surface_habitable_logement:'107,5',conso_5_usages_par_m2_ep:'',emission_ges_5_usages_par_m2:'0',date_etablissement_dpe:'2025-03-22T00:00:00',etiquette_dpe:' c '},'35000');
  assert.deepEqual([d.habitable,d.kwh,d.co2,d.dateDpe,d.dpe],[107.5,null,0,'2025-03-22','C']);
});
test('Seule une date unique départage deux diagnostics différents',()=>{
  const a={id:'a',dateDpe:'2024-01-03'}, b={id:'b',dateDpe:'2025-11-18'};
  assert.equal(diagnosticUnique([a,b]),null);
  assert.equal(diagnosticUnique([a,b,b],b.dateDpe),b);
  assert.equal(diagnosticUnique([a,b,{...b,id:'c'}],b.dateDpe),null);
  assert.equal(diagnosticUnique([a,b],'2020-05-01'),null);
});
test('Maison avec surface concordante à la limite du périmètre avant un terrain exact',()=>{
  const a={habitable:100};
  const score=(terrain,d)=>concordance({terrain,terrainAnnonce:500,tolerance:.05,type:'maison',habitable:100,bati:80,contenanceOfficielle:true,diagnostic:comparerDiagnostic(a,d)}).score;
  assert.ok(score(525,{habitable:101})>score(500,null));
  assert.ok(score(500,null)>score(500,{habitable:150}));
  assert.ok(pointsTerrain(1,true)>pointsTerrain(1.01,true));
  assert.equal(pointsTerrain(Infinity,true),0);
});
test('Comparaison visuelle limitée au décor, sans personnes ni véhicules',()=>{
  assert.deepEqual(communs(['Car','House','Home','Tree','Face'],['face','car','house','tree']),['maison','arbre']);
  assert.deepEqual(communs(['road'],['house']),[]);
});
