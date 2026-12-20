import test from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { auditLocalisation, indexCadastre } from '../benchmarks/audit-localisation.mjs';

const sources={agence:{autorisee:true,nature:'annonces',justification:'Exemples synthétiques'}};
const row={source:'agence',id:'prive',dateObservation:'2026-12-20',codePostal:'35000',type:'maison',
  title:'Maison familiale',desc:'Maison de 112 m² habitables, sur un terrain de 460 m².',
  h:112,g:460,referenceRetiree:true,parcelleUnique:true,insee:'35238',idu:'35238000ZZ9999'};
const charger=()=>new Map([[row.idu,460]]);
const audit=(rows,load=charger)=>auditLocalisation(rows,sources,load,new Set());

test('Une annonce par parcelle, sans identifiant ni texte dans les résultats',()=>{
  const stats=audit([row,{...row,id:'autre',desc:'Autre texte'}]);
  assert.equal(stats.admissibles,1);
  assert.equal(stats.exactes,1);
  assert.equal(stats.deuxSurfacesLues,1);
  assert.equal(stats.exclusions.doublon,1);
  for(const s of [row.idu,row.title,row.desc,row.id,row.insee]) assert.ok(!JSON.stringify(stats).includes(s));
});

test('Les références contradictoires sont écartées avant toute consultation',()=>{
  const forbidden=()=>{throw Error('lecture');};
  assert.equal(audit([row,{...row,idu:'35238000ZZ9998'}],forbidden).exclusions.doublon_contradictoire,2);
  assert.equal(audit([{...row,insee:'35001'}]).exclusions.reference_cadastrale_invalide,1);
  assert.equal(audit([{...row,parcelleUnique:false}]).admissibles,0);
  assert.equal(audit([{...row,desc:'35238 000 ZZ 9999'}]).exclusions.reference_dans_texte,1);
  assert.equal(auditLocalisation([row],{},forbidden,new Set()).exclusions.autorisation_non_documentee,1);
  assert.equal(auditLocalisation([row],sources,forbidden,new Set([row.insee])).exclusions.commune_historique,1);
});

test('Les états indisponible, absent, ambigu et hors marge restent distincts',()=>{
  assert.equal(audit([row],()=>{throw Error();}).exclusions.cadastre_indisponible,1);
  assert.equal(audit([row],()=>new Map()).exclusions.parcelle_absente,1);
  const surface=t=>audit([row],()=>new Map([[row.idu,t]]));
  assert.equal(surface(null).exclusions.contenance_ambigue,1);
  assert.equal(surface(483).proches,1);
  assert.equal(surface(484).exclusions.surface_a_revoir,1);
});

test('Deux biens d’une commune restent dans le même groupe',()=>{
  const b={...row,id:'second',idu:'35238000ZZ9998',desc:'Autre maison'};
  const r=audit([row,b],()=>new Map([[row.idu,460],[b.idu,461]]));
  assert.deepEqual(Object.values(r.groupes).sort(),[0,0,2]);
  assert.equal(r.communesAdmissibles,1);
});

test('Import local gzip et échec confidentiel sur une entrée invalide',()=>{
  const dir=mkdtempSync(join(tmpdir(),'audit-local-'));
  try {
    const data={features:[{properties:{id:row.idu,contenance:460}}]};
    const fichier=join(dir,'lot.jsonl'), manifest=join(dir,'sources.json');
    writeFileSync(join(dir,'cadastre-35238-parcelles.json.gz'),gzipSync(JSON.stringify(data)));
    assert.equal(indexCadastre(dir,row.insee).get(row.idu),460);
    writeFileSync(manifest,JSON.stringify(sources));
    writeFileSync(fichier,JSON.stringify(row));
    const run=()=>spawnSync(process.execPath,['--experimental-strip-types','benchmarks/audit-localisation.mjs',fichier,manifest,dir],{encoding:'utf8'});
    const a=run();
    assert.equal(a.status,0);
    assert.equal(JSON.parse(a.stdout).admissibles,1);
    writeFileSync(fichier,'secret-invalide');
    const b=run();
    assert.equal(b.status,1);
    assert.ok(!(b.stdout+b.stderr).includes('secret-invalide'));
  } finally { rmSync(dir,{recursive:true,force:true}); }
});
