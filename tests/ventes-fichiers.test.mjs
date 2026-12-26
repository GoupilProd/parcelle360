import test from 'node:test';
import assert from 'node:assert/strict';
import { communesDesSections, derniereDate, lignesAutour, regrouper, statistiques } from '../src/geo/dvf.ts';
import { summarize } from '../server/src/worker.js';
import { registerHooks } from 'node:module';

// Les imports de l'appli n'ont pas d'extension : Metro la trouve, Node non.
registerHooks({ resolve: (s, c, suite) => suite(s.startsWith('.') && !/\.\w+$/.test(s) ? s + '.ts' : s, c) });
const { brancherCache, ventesAutour } = await import('../src/api/ventes.ts');

const NOMS='id_mutation,date_mutation,numero_disposition,nature_mutation,valeur_fonciere,adresse_numero,adresse_suffixe,adresse_nom_voie,adresse_code_voie,code_postal,code_commune,nom_commune,code_departement,ancien_code_commune,ancien_nom_commune,id_parcelle,ancien_id_parcelle,numero_volume,lot1_numero,lot1_surface_carrez,lot2_numero,lot2_surface_carrez,lot3_numero,lot3_surface_carrez,lot4_numero,lot4_surface_carrez,lot5_numero,lot5_surface_carrez,nombre_lots,code_type_local,type_local,surface_reelle_bati,nombre_pieces_principales,code_nature_culture,nature_culture,code_nature_culture_speciale,nature_culture_speciale,surface_terrain,longitude,latitude'.split(',');
const P=[-1.8,48.1];
const base={id_mutation:'2024-1',date_mutation:'2024-05-02',nature_mutation:'Vente',valeur_fonciere:'250000',adresse_numero:'12',adresse_nom_voie:'RUE DU TEST',nom_commune:'Ville',id_parcelle:'35240000AB0001',type_local:'Maison',surface_reelle_bati:'100',nombre_pieces_principales:'5',code_nature_culture:'S',surface_terrain:'500',longitude:'-1.8',latitude:'48.1'};
const ligne=o=>{const l={...base,...o};return NOMS.map(n=>{const v=String(l[n]??'');return /[",]/.test(v)?'"'+v.replaceAll('"','""')+'"':v}).join(',')};
const csv=(...l)=>[NOMS.join(','),...l.map(ligne)].join('\n')+'\n';

test('Rayon : la vente est gardée entière, même si une parcelle est plus loin',()=>{
  const t=csv({},{id_parcelle:'35240000AB0002',type_local:'',surface_reelle_bati:'',surface_terrain:'300',longitude:'-1.5'},{id_mutation:'2024-2',longitude:'-1.5'},{id_mutation:'2024-3',longitude:'',latitude:''});
  const v=regrouper(lignesAutour(t,P,500),P);
  assert.equal(v.length,1);
  assert.deepEqual([v[0].terrain,v[0].prixM2,v[0].distance,v[0].parcelles.length],[800,2500,0,2]);
});
test('Virgule et guillemets dans une adresse',()=>{
  const [v]=regrouper(lignesAutour(csv({adresse_nom_voie:'RUE "A", B'}).replaceAll('\n','\r\n'),P,500),P);
  assert.equal(v.adresse,'12 RUE "A", B');
  assert.equal(v.type,'maison');
});
test('Un format changé est une panne, pas une absence de ventes',()=>{
  assert.throws(()=>lignesAutour('id;date\n1;2\n',P,500),/Format/);
  assert.throws(()=>lignesAutour('<html>panne</html>',P,500),/Format/);
});
test('Même résultat que l’ancien regroupement sur des ventes tirées au hasard',()=>{
  let g=5;const r=n=>(g=(g*48271)%2147483647)%n,l=[];
  for(let i=0;i<900;i++)l.push({id_mutation:'2024-'+Math.floor(i/3+r(2)*.4),type_local:['Maison','Appartement','Dépendance','Local industriel. commercial ou assimilé',''][r(5)],surface_reelle_bati:['','80','120'][r(3)],nombre_pieces_principales:String(r(6)),code_nature_culture:['','S','AB'][r(3)],surface_terrain:['','300','700'][r(3)],id_parcelle:'35240000AB000'+r(4),valeur_fonciere:['','1','180000'][r(3)],nature_mutation:r(9)?'Vente':'Echange'});
  l.sort((a,b)=>a.id_mutation.localeCompare(b.id_mutation));
  const lignes=lignesAutour(csv(...l),P,500);
  const net=x=>x.map(({lon,lat,distance,id,...v})=>JSON.stringify(v)).sort();
  assert.deepEqual(net(regrouper(lignes,P)),net(summarize(lignes)));
});
test('Statistiques, dernière date et arrondissements',()=>{
  const t=csv({},{id_mutation:'2025-2',date_mutation:'2025-01-03',valeur_fonciere:'350000'});
  const s=statistiques(regrouper(lignesAutour(t,P,500),P));
  assert.deepEqual([s.maison.nombre,s.maison.medianeM2,Object.keys(s.maison.parAnnee)],[2,3000,['2024','2025']]);
  assert.equal(derniereDate([t]),'2025-01-03');
  assert.deepEqual(communesDesSections([{properties:{code_dep:'75',code_com:'056',code_arr:'115',code_insee:'75056'}},{properties:{code_dep:'35',code_com:'240',code_arr:'000',code_insee:'35240'}},{properties:{}}]),['75115','35240']);
});
const reseau=(t,f,insee='35240')=>t.mock.method(globalThis,'fetch',async u=>u.includes('apicarto')?{ok:true,json:async()=>({features:[{properties:{code_dep:insee.slice(0,2),code_insee:insee}}]})}:f(u));
test('Année non publiée : ignorée ; panne : signalée ; tout absent : erreur',async t=>{
  const an=new Date().getFullYear();
  const m=reseau(t,u=>u.includes(`/${an}/`)?{ok:false,status:404}:{ok:true,text:async()=>csv({})});
  const r=await ventesAutour(P,500);
  assert.deepEqual([r.nombre,r.couverture.complete,r.jusquau],[1,true,'2024-05-02']);
  const n=m.mock.callCount();
  await ventesAutour(P,1000);
  assert.ok(m.mock.callCount()<=n+2,'fichiers déjà lus non redemandés');
  m.mock.restore();
  const p=reseau(t,u=>u.includes(`/${an-1}/`)?{ok:false,status:500}:{ok:true,text:async()=>csv({})},'35001');
  assert.equal((await ventesAutour(P,500)).couverture.complete,false);
  p.mock.restore();
  const a=reseau(t,()=>({ok:false,status:404}),'35002');
  await assert.rejects(ventesAutour(P,500),/indisponibles/);
  a.mock.restore();
  reseau(t,()=>assert.fail('aucun fichier à demander'),'67482');
  await assert.rejects(ventesAutour(P,500),/Alsace-Moselle/);
});
test('Repère de vente stable d’une publication à l’autre, et unique',()=>{
  const a=regrouper(lignesAutour(csv({},{id_mutation:'2024-9'}),P,500),P), b=regrouper(lignesAutour(csv({id_mutation:'2024-77'}),P,500),P);
  assert.equal(new Set(a.map(v=>v.id)).size,2);
  assert.ok(a.some(v=>v.id===b[0].id));
});
test('Grande ville : années récentes d’abord, le reste à la demande ; fichiers gardés',async t=>{
  const an=new Date().getFullYear(), garde=new Map(); let demandes=0;
  brancherCache({lire:async n=>garde.has(n)?{texte:garde.get(n),recent:true}:null,ecrire:async(n,x)=>void garde.set(n,x)});
  const gros=y=>csv({date_mutation:y+'-01-01',id_mutation:y+'-1'})+(ligne({longitude:'2',latitude:'44'})+'\n').repeat(12000);
  reseau(t,u=>{demandes++;const y=/csv\/(\d+)/.exec(u)[1];return +y===an?{ok:false,status:404}:{ok:true,text:async()=>gros(y)}},'31555');
  const r=await ventesAutour(P,500);
  assert.ok(r.anneesNonLues>0&&r.depuis>an-5&&r.nombre===an-r.depuis);
  assert.equal(r.couverture.complete,true);
  const tout=await ventesAutour(P,500,undefined,true);
  assert.deepEqual([tout.anneesNonLues,tout.depuis,tout.nombre,demandes,garde.size],[0,an-5,5,6,5]);
});
