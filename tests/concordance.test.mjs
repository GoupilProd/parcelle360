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
  assert.ok(inconnu.score > vide.score);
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

test('marge minimale de 3 m² et présence de bâti', () => {
  const a = {...entree, terrainAnnonce:20, terrain:22, tolerance:.02};
  assert.equal(concordance(a).criteres[0].etat,'proche');
  assert.ok(concordance({...a,terrain:21}).score > concordance(a).score);
  assert.ok(concordance({...a,bati:0}).score < concordance(a).score);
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

import { comparerDiagnostic, lireDiagnostic } from '../src/geo/diagnosticAnnonce.ts';
import { dateDpeISO } from '../src/geo/annonceIndices.ts';
test('lecture des mesures et des dates françaises, sans contamination des recommandations', () => {
  const a = lireAnnonce('Maison 120 m². Emprise au sol : 80 m². Terrain 500 m². DPE : D / GES : B\nÉnergie primaire : 219,1 kWhEP/m²/an\nÉnergie finale : 110 kWh/m2/an\n8 kgCO2/m2/an\nDate de réalisation du diagnostic énergétique : 20/06/2024\nAnnonces similaires\nDPE A 45 kWh/m²/an');
  assert.deepEqual([a.habitable,a.emprise,a.dpe,a.ges,a.kwh,a.co2,a.dateDpe],[120,80,'D','B',219.1,8,'2024-06-20']);
  assert.equal(dateDpeISO('31/02/2025'),null);
  assert.equal(dateDpeISO('29/02/2024'),'2024-02-29');
});
test('aucune classe inventée à partir des échelles, du texte ou des valeurs contradictoires', () => {
  for (const t of ['DPE A B C D E F G','DPE\nA\nB\nC','DPE a été réalisé','DPE : C ou D','DPE C\nClasse énergie E','GES B']) assert.equal(lireAnnonce(t).dpe,null,t);
  assert.equal(lireAnnonce('Classe énergie\nF\nGES\nB').dpe,'F');
  assert.equal(lireAnnonce('230 kWh/m²/an et 250 kWh/m²/an').kwh,null);
  assert.equal(lireAnnonce('0 kg CO₂/m²/an').co2,0);
});
test('surface habitable, mesures et date priment sur terrain exact et lettres seules', () => {
  const a = lireAnnonce('Maison 140 m². Terrain 500 m². DPE D GES B. 219 kWh/m²/an. 8 kgCO2/m²/an. DPE du 20/06/2024');
  const row = {numero_dpe:'test',code_insee_ban:'56000',numero_voie_ban:'2',type_batiment:'maison',_geopoint:'47.6,-2.7',surface_habitable_logement:140,conso_5_usages_par_m2_ep:219.4,emission_ges_5_usages_par_m2:8,date_etablissement_dpe:'2024-06-20',etiquette_dpe:'D',etiquette_ges:'B'};
  const d = lireDiagnostic(row,'56000');
  assert.deepEqual(d.point,[-2.7,47.6]);
  assert.equal(lireDiagnostic({...row,numero_voie_ban:null},'56000'),null);
  assert.equal(lireDiagnostic({...row,type_batiment:'appartement'},'56000'),null);
  const score = (terrain,diag) => concordance({...entree,terrain,diagnostic:comparerDiagnostic(a,diag)}).score;
  assert.ok(score(510,d)>score(500,{...d,habitable:70,co2:40,kwh:300,dateDpe:'2023-02-01'}));
  assert.ok(score(510,d)>score(500,null));
  assert.ok(comparerDiagnostic(a,d).points>comparerDiagnostic({...a,kwh:310,co2:70},d).points);
  assert.ok(concordance({...entree,principale:90,emprise:90}).score>concordance({...entree,principale:45,emprise:90}).score);
});

import { pistesEnergie, rechercheEnergie } from '../src/geo/diagnosticAnnonce.ts';
test('sans terrain, deux critères précis concordants sur le même diagnostic', () => {
  const annonce = {type:'maison',habitable:100,dpe:'A',ges:'A',kwh:80};
  assert.equal(rechercheEnergie({...annonce,kwh:null}),false);
  assert.equal(rechercheEnergie({...annonce,type:'terrain'}),false);
  assert.equal(rechercheEnergie(annonce),true);
  const bon = {...annonce,id:'1'};
  assert.deepEqual(pistesEnergie(annonce,[{...bon,kwh:150},{...bon,habitable:65},bon]),[bon]);
  const c = concordance({...entree,terrainAnnonce:null,diagnostic:comparerDiagnostic(annonce,bon)});
  assert.ok(Number.isFinite(c.score));
  assert.ok(!c.criteres.some(k=>k.nom==='Surface du terrain'));
});
