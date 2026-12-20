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

// Lot de contrôle indépendant. Les surfaces sont fournies pour isoler
// le classement. Le numéro et la section servent uniquement après le tri.
// Les sources sont identifiées par leur URL publique.
const controle = [
  ["Ruffec Charente","16292","AI",71,937,122.79,"https://avoventes.fr/enchere/maison-dhabitation-en-cours-de-renovation-a-ruffec-charente"],
  ["Livry-Gargan","93046","A",5322,385,151.28,"https://avoventes.fr/enchere/maison-a-livry-gargan-1"],
  ["Pontivy","56178","BI",42,501,92.16,"https://avoventes.fr/enchere/vente-aux-encheres-maison-dhabitation-a-pontivy-56"],
  ["Besançon","25056","IL",154,631,91.86,"https://avoventes.fr/enchere/maison-a-besancon"],
  ["Marcq Yvelines","78364","U",488,1004,237.47,"https://avoventes.fr/enchere/maison-a-marcq"],
  ["Lerm-et-Musset","33239","B",277,3000,74.13,"https://avoventes.fr/enchere/maison-dhabitation-a-lerm-et-musset"],
  ["Genté","16151","C",26,2590,149.52,"https://avoventes.fr/enchere/maison-a-gente"],
  ["Marsannay-la-Côte","21390","BA",548,201,103.3,"https://avoventes.fr/enchere/une-maison-dhabitation-a-marsannay-la-cote"],
  ["Frouard","54215","AO",56,229,67.6,"https://avoventes.fr/enchere/une-maison-a-usage-dhabitation-a-frouard"],
  ["Mantes-la-Ville","78362","AT",708,400,130.56,"https://avoventes.fr/enchere/une-maison-dhabitation-a-mantes-la-ville-2"],
  ["Nîmes","30189","LM",165,344,98.27,"https://avoventes.fr/enchere/maison-elevee-dun-etage-sur-rez-de-chaussee-avec-garage-attenant"],
  ["Lévignacq","40154","D",362,1032,86.03,"https://avoventes.fr/enchere/maison-a-levignacq"],
  ["Gauciel","27280","C",156,909,105.21,"https://avoventes.fr/enchere/maison-a-gauciel"],
  ["Le Cannet-des-Maures","83031","G",1039,857,156.31,"https://avoventes.fr/enchere/maison-a-cannet-des-maures"],
  ["Clarac Haute-Garonne","31147","ZA",164,1932,95,"https://avoventes.fr/enchere/maison-a-usage-dhabitation-avec-garage-et-jardin-autour-a-clarac"],
  ["Champigny-sur-Marne","94017","BR",5,589,108.2,"https://avoventes.fr/enchere/un-pavillon-dhabitation-a-champigny-sur-marne-1"],
  ["Étréchy Essonne","91226","AB",648,813,106.29,"https://encheres-publiques.com/fr/encheres/immobilier/maisons/etrechy-91/une-maison-situee-route-chauffour-etrechy_121960"],
  ["Nemours","77333","AY",26,350,369.45,"https://encheres-publiques.com/fr/encheres/immobilier/maisons/nemours-77/une-maison-situee-rue-paris-nemours_122137"],
  ["Rolleville","76534","B",10,510,76.2,"https://encheres-publiques.com/fr/encheres/immobilier/maisons/rolleville-76/une-maison-situee-cite-coussin-rolleville_121474"],
  ["Cognac","16102","AD",143,120,114.4,"https://encheres-publiques.com/fr/encheres/immobilier/maisons/cognac-16/une-maison-situee-rue-jules-brisson-cognac_123187"],
  ["Saint-Brandan","22277","ZH",330,1052,70,"https://encheres-publiques.com/fr/encheres/immobilier/maisons/saint-brandan-22/une-maison-individuelle-situee-lanvia-saint-brandan_116653"],
  ["Saint-Martin-d’Hères","38421","AL",395,766,147.44,"https://encheres-publiques.com/fr/encheres/immobilier/maisons/saint-martin-d-heres-38/une-maison-situee-rue-georges-bellemain-saint-martin-heres_105559"],
];
test('Lot cadastral distinct des huit exemples de développement',()=>{
  const keys=new Set(cas.map(x=>x[1]));
  for(const [,code,section,numero,terrain,habitable] of controle){
    assert.ok(!keys.has(code) && /^\d{5}$/.test(code));
    assert.ok(section && numero>0 && terrain>0 && habitable>0);
    keys.add(code);
  }
});

// Mesure réseau informative sur demande, pour éviter de solliciter les services à chaque compilation.
// Relance manuelle avec PARCELLE_BENCH=1 et Node >= 22.15.
// Une indisponibilité de l’IGN ou de l’ADEME doit rester visible.
if (process.env.PARCELLE_BENCH === '1' || process.env.GITHUB_REF === 'refs/heads/v0.12.0-cadastre') {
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
    const {mesureDvf}=await import('../benchmarks/dvf.mjs');
    hooks.deregister();
    await mesureDvf(controle.map(row=>row[1])).catch(e=>console.log('DVF erreur',e.name));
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
      for (const [nom,code,section,numero,terrain,habitable] of controle) {
        try {
          const r=await chercherParcelles(code,{type:'maison',terrain,habitable},.05);
          const i=r.candidats.findIndex(c=>c.parcel.section===section && Number(c.parcel.numero)===numero);
          const target=r.candidats[i];
          console.log('MESURE',JSON.stringify({nom,nb:r.total,examines:r.examinees,bati:r.batiDisponibles,
            rang:i<0?null:i+1,exAequo:target?.exAequo ?? null,
            complet:r.complete,diag:r.diagnostics}));
        } catch(e) { console.log('MESURE',nom,'indisponible',e.message); }
      }
      console.log('MESURE HTTP',JSON.stringify(failures));
    } finally { globalThis.fetch=original; }
  });
}
