import test from 'node:test';
import assert from 'node:assert/strict';
import { lireAnnonce } from '../src/geo/annonceIndices.ts';

// Extraits de travail abrégés et reformulés. Les adresses sont retirées.
// Commune INSEE fournie comme après sélection manuelle. Référence réservée à l’évaluation.
// Sources AvoVentes (commune) et Enchères publiques (identifiant de la fiche).
const cas = [
  ['Briare','45053','AP',192,656,112.26,'Maison d’habitation, superficie habitable totale de 112,26 m². Terrain cadastré pour 6a 56ca.'],
  ['Houlbec-Cocherel','27343','AD',186,2445,140.87,'Maison sur un terrain cadastré pour 24a 45ca. Surface habitable : 140,87 m².'],
  ['Fontaine-sous-Jouy','27254','D',309,1150,185.97,'Maison, superficie totale habitable de 185,97 m². Terrain d’une contenance de 11 ares 50 ca.'],
  ['Fontaine-Mâcon 122552','10153','E',1064,1038,86.34,'Maison, surface habitable de 86,34 m² hors annexes, sur un terrain de 1 038 m².'],
  ['Fontainebleau 122553','77186','AE',312,543,157.07,'Maison avec une superficie habitable de 157,07 m² et un jardin sur un terrain de 543 m².'],
  ['Cenon 131415','33119','AY',290,202,96,'Maison à rénover. Surface habitable : 96 m². Terrain de 202 m².'],
  ['Camon 122917','80164','AH',79,210,66,'Maison de plain-pied de 66 m² habitable avec dépendances sur un terrain de 210 m².'],
  ['Moret-Loing-et-Orvanne 122643','77316','AH',13,70,82.63,'Maison avec une superficie habitable de 82,63 m² sur un terrain de 70 m².'],
];
for (const [nom,,,,terrain,habitable,texte] of cas) {
  test('Lecture des deux surfaces · '+nom,()=>{
    const a=lireAnnonce(texte);
    assert.deepEqual([a.type,a.terrain,a.habitable],['maison',terrain,habitable]);
  });
}

test('Unités cadastrales et cas ambigus',()=>{
  assert.equal(lireAnnonce('Terrain 1 ha 02 a 05 ca').terrain,10205);
  assert.equal(lireAnnonce('Maison, contenance 32 ares 07 centiares').terrain,3207);
  assert.equal(lireAnnonce('Terrain 6a 56ca et parcelle 4a 02ca').terrain,null);
  assert.equal(lireAnnonce('Maison 6 a 56 ca').terrain,null);
  assert.equal(lireAnnonce('Terrain 656 m² soit 6a 56ca').terrain,656);
});

test('Autres formulations · Genay, Aumale, Sucy-en-Brie et Rai',()=>{
  const genay=lireAnnonce('Maison sur terrain cadastré, d’une surface de 16 ares et 55 centiares. Surface habitable de 106,55m².');
  assert.deepEqual([genay.terrain,genay.habitable],[1655,106.55]);
  const aumale=lireAnnonce('Maison. Surface habitable 152,04m². Sur un terrain de 48 ares 09 centiares.');
  assert.deepEqual([aumale.terrain,aumale.habitable],[4809,152.04]);
  const sucy=lireAnnonce('Maisonnette avec jardin. Surface habitable (Loi Boutin - hors autres surfaces) : 26,2 m². Contenance de 02 ares 94 centiares.');
  assert.deepEqual([sucy.type,sucy.terrain,sucy.habitable],['maison',294,26.2]);
  const rai=lireAnnonce('Maison individuelle. Surface habitable (Loi Carrez - hors garage, buanderie et grenier) : 121,10 m². Contenance de 00 hectare 06 ares 51 centiares.');
  assert.deepEqual([rai.terrain,rai.habitable],[651,null]);
});

// Mesure réseau informative sur demande, pour éviter de solliciter les services à chaque compilation.
// Relance manuelle avec PARCELLE_BENCH=1 et Node >= 22.15.
// Une indisponibilité de l’IGN ou de l’ADEME doit rester visible.
if (process.env.PARCELLE_BENCH === '1') {
  test('Mesure sur les services publics avec la recherche de production', async () => {
    const {registerHooks} = await import('node:module');
    const {existsSync} = await import('node:fs');
    const {setTimeout:pause} = await import('node:timers/promises');
    // Résoudre les imports relatifs sans extension du projet Expo sous Node.
    const hooks=registerHooks({resolve(id,ctx,next) {
      if(id.startsWith('.') && ctx.parentURL?.includes('/src/') && existsSync(new URL(id+'.ts',ctx.parentURL))) {
        return next(id+'.ts',ctx);
      }
      return next(id,ctx);
    }});
    const {chercherParcelles}=await import('../src/api/annonce.ts');
    hooks.deregister();
    const original=globalThis.fetch;
    let next=0;
    const failures={};
    globalThis.fetch=async (url,opts)=>{
      const host=new URL(url).hostname;
      if(host==='data.geopf.fr'){
        const start=Math.max(Date.now(),next);
        next=start+220;
        await pause(start-Date.now());
      }
      const res=await original(url,opts);
      if(!res.ok) {
        const key=host+' '+res.status;
        failures[key]=(failures[key]??0)+1;
      }
      return res;
    };
    try {
      for (const [nom,code,section,numero,,,texte] of cas) {
        try {
          const r=await chercherParcelles(code,lireAnnonce(texte),.05);
          const i=r.candidats.findIndex(c=>c.parcel.section===section && Number(c.parcel.numero)===numero);
          const target=r.candidats[i];
          console.log('MESURE',JSON.stringify({nom,nb:r.total,examines:r.examinees,bati:r.batiDisponibles,
            rang:i<0?null:i+1,exAequo:target?r.candidats.filter(c=>c.score===target.score).length:null,
            complet:r.complete,diag:r.diagnostics}));
        } catch(e) { console.log('MESURE',nom,'indisponible',e.message); }
      }
      console.log('MESURE HTTP',JSON.stringify(failures));
    } finally { globalThis.fetch=original; }
  });
}
