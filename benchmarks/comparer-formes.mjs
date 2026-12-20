// Exécution explicite uniquement. Une recherche réseau par cas, deux classements
// sur les mêmes données. Ne sortir ni les références ni les adresses.
import { registerHooks } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import { setTimeout as pause } from 'node:timers/promises';
import { deepEqual, equal } from 'node:assert/strict';
import { ordonnerVingt as ordonner } from '../src/geo/formeParcelle.ts';

let avant;
export function ordonnerVingt(classes, type, terrain) {
  avant = classes.slice(0, 20);
  return ordonner(classes, type, terrain);
}

async function mesurer() {
  const fichier = readFileSync(new URL('../tests/terrain.test.mjs',import.meta.url),'utf8');
  const extraits = process.argv.includes('--extraits');
  const cas = extraits
    ? [...fichier.matchAll(/\['[^']+','(\d{5})','(\w+)',(\d+),([\d.]+),([\d.]+),'([^']+)'\]/g)].map(([,code,section,n,t,h,texte])=>[null,code,section,+n,+t,+h,texte])
    : JSON.parse(fichier.split('const controle = ')[1].split('];')[0].trimEnd().replace(/,$/,'') + ']');
  equal(cas.length,extraits ? 8 : 22);
  const { lireAnnonce } = await import('../src/geo/annonceIndices.ts');
  const hooks = registerHooks({ resolve(id,ctx,next) {
    if (id === '../geo/formeParcelle' && ctx.parentURL?.endsWith('/src/api/annonce.ts'))
      return {url:import.meta.url,shortCircuit:true};
    if (id.startsWith('.') && ctx.parentURL?.includes('/src/') && existsSync(new URL(id+'.ts',ctx.parentURL)))
      return next(id+'.ts',ctx);
    return next(id,ctx);
  }});
  const { chercherParcelles } = await import('../src/api/annonce.ts');
  hooks.deregister();
  const original = globalThis.fetch;
  let prochain = 0;
  globalThis.fetch = async (url, opts) => {
    if (new URL(url).hostname === 'data.geopf.fr') {
      const debut = Math.max(Date.now(),prochain);
      prochain = debut + 220;
      await pause(Math.max(0,debut-Date.now()));
    }
    return original(url,opts);
  };
  const bilan = { indisponibles:0, partiels:0, mieux:0, moinsBien:0, identiques:0,
    avant:[0,0,0], apres:[0,0,0] };
  try {
    for (const [,code,section,numero,terrain,habitable,texte] of cas) {
      avant = undefined;
      const annonce = extraits ? lireAnnonce(texte) : { type:'maison',terrain,habitable };
      equal(annonce.terrain,terrain);
      equal(annonce.habitable,habitable);
      let r;
      try {
        r = await chercherParcelles(code,annonce,.05);
      } catch {
        bilan.indisponibles++;
        continue;
      }
      if (!r.complete) bilan.partiels++;
      const ids = liste => liste.map(c=>c.parcel.idu).sort();
      deepEqual(ids(avant),ids(r.candidats));
      deepEqual(avant.map(c=>c.score),r.candidats.map(c=>c.score));
      const rang = liste => liste.findIndex(c=>c.parcel.section===section && Number(c.parcel.numero)===numero)+1 || 21;
      const a = rang(avant), b = rang(r.candidats);
      bilan[a===b?'identiques':a>b?'mieux':'moinsBien']++;
      for (const [i,k] of [1,3,20].entries()) {
        bilan.avant[i] += Number(a<=k);
        bilan.apres[i] += Number(b<=k);
      }
      console.log(JSON.stringify(bilan));
    }
  } finally {
    globalThis.fetch = original;
  }
  console.log('Bilan',JSON.stringify(bilan));
}

// Laisser le module se charger avant que le résolveur ne le réimporte.
mesurer().catch(e=>{ console.error(e.name); process.exitCode=1; });
